import { create } from "zustand";
import {
  api,
  waitForLocalServer,
  setAuthToken,
  setAuthLostHandler,
} from "../services/api.js";
import { streamChat } from "../services/stream.js";
import * as biometric from "../services/biometric.js";
import { readFiles } from "../utils/files.js";
import { contextUsage, AUTO_COMPACT_AT } from "../utils/context.js";
import {
  findModel,
  keyOf,
  supports,
  effectiveThink,
  renderSystemPrompt,
} from "../utils/models.js";

const STREAM_ID = "__streaming__";

// App-wide preferences, each persisted as its own key in the settings table.
export const DEFAULT_SETTINGS = {
  systemPrompt: "",
  theme: "dark", // dark | light | system
  accent: "terracotta",
  chatWidth: "normal", // normal | wide | full
  uiScale: "md", // sm | md | lg | xl — whole interface
  chatFontSize: "md", // sm | md | lg | xl — message text
  chatFont: "sans", // sans | serif | mono
  lineHeight: "normal", // compact | normal | relaxed
  motion: "system", // system | full | reduced
  autoTitle: true,
  sendOnEnter: true,
  showStats: true,
  expandThinking: false,
  keepAlive: "", // Ollama keep_alive default ("" = Ollama's own default)
  ollamaUrl: "",
  autoLockMinutes: 0, // 0 = never (only when a password is set)
  autoCompact: true, // summarise older messages when the context is ~80% full
  memory: "auto", // long-term memory: auto | explicit (only when asked) | off
  fileCreation: true, // models may answer with downloadable files (```file:name.ext)
};

// Appearance is mirrored to localStorage so the lock screen (shown before the
// encrypted settings can be read) already uses the user's theme and sizes.
const APPEARANCE_KEYS = [
  "theme",
  "accent",
  "chatWidth",
  "uiScale",
  "chatFontSize",
  "chatFont",
  "lineHeight",
  "motion",
];

function cacheAppearance(settings) {
  const out = {};
  for (const k of APPEARANCE_KEYS) out[k] = settings[k];
  writeLocal("atlas.appearance", out);
}

// Replace the in-flight assistant placeholder via a mutator function.
function patchStreaming(set, mutate) {
  set((s) => ({
    messages: s.messages.map((m) => (m.id === STREAM_ID ? mutate(m) : m)),
  }));
}

function readLocal(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

// Map a pre-Ollama "claude-sonnet-4-6" selection to a catalog key.
function normalizeKey(key) {
  if (!key) return null;
  return key.includes("/") ? key : `anthropic/${key}`;
}

let toastSeq = 0;

export const useStore = create((set, get) => ({
  /* ----------------------------- state ----------------------------- */
  chats: [],
  activeChatId: null,
  activeChat: null,
  messages: [],
  catalog: {
    models: [],
    providers: [],
    keys: {},
    running: [],
    ollama: { online: false, version: null, url: "" },
    defaultModel: "",
  },
  catalogLoading: false,
  selectedModel: null,
  savedModel: null, // the user's persisted choice
  modelIsFallback: false, // selectedModel is a stand-in while savedModel is unavailable
  settings: { ...DEFAULT_SETTINGS, ...readLocal("atlas.appearance", {}) },
  auth: { passwordSet: false, locked: false, dbPath: "" },
  // Touch ID unlock (macOS app only) — see services/biometric.js
  biometric: { available: false, touchId: false, enabled: false },
  modelPrefs: {}, // model key -> { think, options: {…}, keepAlive, system }
  draftAttachments: [],
  draftChatSystem: "", // system prompt for a chat that doesn't exist yet
  draftCollectionId: null, // knowledge-base collection for a chat that doesn't exist yet
  collections: [],
  libraryOpen: false,
  memories: [],
  memoryMax: 100,
  searchQuery: "",
  streaming: false,
  compacting: false,
  abortFn: null,
  settingsOpen: false,
  settingsTab: "general",
  chatSettingsOpen: false,
  sidebarCollapsed: readLocal("atlas.sidebarCollapsed", false),
  toasts: [],
  ready: false,
  error: null,

  /* ----------------------------- init ------------------------------ */
  async init() {
    setAuthLostHandler(() => get()._handleAuthLost());
    try {
      set({ ready: true });
      await waitForLocalServer({ retries: 20, delayMs: 250 });
      const status = await api.authStatus();
      set({ auth: status });
      await get().refreshBiometric();
      if (status.locked) return;
      await get()._loadData();
    } catch (err) {
      set({ error: `Yerel sunucuya ulaşılamıyor: ${err.message}`, ready: true });
    }
  },

  // Load everything that lives in the (possibly encrypted) database.
  async _loadData() {
    try {
      const [catalog, saved, chats, collections] = await Promise.all([
        api.getCatalog(),
        api.getSettings(),
        api.listChats(),
        api.listCollections().catch(() => []),
      ]);
      const settings = { ...DEFAULT_SETTINGS };
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (saved[key] !== undefined && saved[key] !== null) settings[key] = saved[key];
      }
      set({
        catalog,
        chats,
        settings,
        modelPrefs: saved.modelPrefs || {},
        selectedModel: normalizeKey(saved.selectedModel),
        savedModel: normalizeKey(saved.selectedModel),
        collections,
        ready: true,
      });
      cacheAppearance(settings);
      get()._ensureValidModel();
    } catch (err) {
      if (!get().auth.locked) {
        set({ error: `Yerel sunucuya ulaşılamıyor: ${err.message}`, ready: true });
      }
    }
  },

  /* ----------------------------- lock ------------------------------ */
  async unlock(password) {
    const { token } = await api.unlock(password);
    setAuthToken(token);
    set((s) => ({ auth: { ...s.auth, locked: false }, error: null }));
    await get()._loadData();
  },

  /** Touch ID → password from the Keychain → normal unlock. */
  async unlockWithBiometric() {
    const password = await biometric.unlockWithBiometric();
    try {
      await get().unlock(password);
    } catch (err) {
      // The stored password went stale (changed from another install?) — forget it.
      if (err.code === "WRONG_PASSWORD") await get().disableBiometric();
      throw err;
    }
  },

  async refreshBiometric() {
    set({ biometric: await biometric.biometricStatus() });
  },

  /** Verifies `password` with the server, then confirms with Touch ID and stores it. */
  async enableBiometric(password) {
    await api.unlock(password); // throws WRONG_PASSWORD
    await biometric.enableBiometric(password);
    await get().refreshBiometric();
  },

  async disableBiometric() {
    await biometric.disableBiometric().catch(() => {});
    await get().refreshBiometric();
  },

  async lock() {
    if (!get().auth.passwordSet) return;
    if (get().streaming) get().stop();
    await api.lock().catch(() => {});
    get()._handleAuthLost();
  },

  // Drop the session and everything decrypted from the database.
  _handleAuthLost() {
    setAuthToken(null);
    set((s) => ({
      auth: { ...s.auth, locked: true },
      chats: [],
      messages: [],
      activeChatId: null,
      activeChat: null,
      draftAttachments: [],
      draftChatSystem: "",
      draftCollectionId: null,
      collections: [],
      libraryOpen: false,
      memories: [],
      modelPrefs: {},
      searchQuery: "",
      streaming: false,
      abortFn: null,
      settingsOpen: false,
      chatSettingsOpen: false,
      error: null,
    }));
  },

  /** Set (current empty), change, or remove (next empty) the password. */
  async setPassword(current, next) {
    const result = await api.setPassword(current, next);
    setAuthToken(result.token);
    set((s) => ({ auth: { ...s.auth, passwordSet: result.passwordSet, locked: false } }));
    // Keep Touch ID in step: follow a changed password, forget a removed one.
    if (get().biometric.enabled) {
      if (next) await biometric.updateBiometric(next).catch(() => {});
      else await get().disableBiometric();
    }
  },

  /* ---------------------------- catalog ---------------------------- */
  async refreshCatalog() {
    set({ catalogLoading: true });
    try {
      const catalog = await api.getCatalog();
      set({ catalog });
      get()._ensureValidModel();
    } catch {
      /* keep the previous catalog */
    } finally {
      set({ catalogLoading: false });
    }
  },

  /** Free RAM/VRAM by evicting models from Ollama right away. */
  // Ollama defers the unload of a model that's still serving a request, so
  // check what actually left memory before reporting.
  async unloadModels(names) {
    const short = (n) => n.split("/").pop();
    const results = await Promise.allSettled(names.map((n) => api.ollamaUnload(n)));
    const failed = results.filter((r) => r.status === "rejected");
    await new Promise((r) => setTimeout(r, 700));
    await get().refreshRunning();
    const still = names.filter((n) => get().catalog.running.some((r) => r.name === n));

    if (failed.length) get().toast(`Boşaltılamadı: ${failed[0].reason?.message}`, "error");
    else if (still.length)
      get().toast(
        `${still.map(short).join(", ")} şu an kullanımda — mevcut istek bitince bellekten boşaltılacak.`,
      );
    else
      get().toast(
        names.length === 1
          ? `${short(names[0])} bellekten boşaltıldı`
          : `${names.length} model bellekten boşaltıldı`,
      );
  },

  async refreshRunning() {
    try {
      const running = await api.ollamaRunning();
      set((s) => ({ catalog: { ...s.catalog, running } }));
    } catch {
      /* offline */
    }
  },

  // Fall back to the default model when the saved one is unavailable
  // (deleted, Ollama offline, …), and switch back once it reappears.
  _ensureValidModel() {
    const { selectedModel, savedModel, modelIsFallback, catalog } = get();
    const { models } = catalog;
    if (models.length === 0) return;
    const savedAvailable = Boolean(findModel(models, savedModel));
    if (modelIsFallback && savedAvailable) {
      set({ selectedModel: savedModel, modelIsFallback: false });
    } else if (!findModel(models, selectedModel)) {
      set(
        savedAvailable
          ? { selectedModel: savedModel, modelIsFallback: false }
          : { selectedModel: catalog.defaultModel, modelIsFallback: true },
      );
    }
  },

  currentModel() {
    const { catalog, selectedModel } = get();
    return findModel(catalog.models, selectedModel);
  },

  prefsFor(key) {
    return get().modelPrefs[key] || {};
  },

  /* ---------------------------- chats ------------------------------ */
  async refreshChats() {
    const { searchQuery } = get();
    set({ chats: await api.listChats(searchQuery || undefined) });
  },

  setSearch(q) {
    set({ searchQuery: q });
    get().refreshChats();
  },

  newChat() {
    if (get().streaming) get().stop();
    set({
      activeChatId: null,
      activeChat: null,
      messages: [],
      error: null,
      draftChatSystem: "",
      draftCollectionId: null,
    });
    requestAnimationFrame(() => document.getElementById("composer-input")?.focus());
  },

  async selectChat(id) {
    if (id === get().activeChatId) return;
    if (get().streaming) get().stop();
    set({ activeChatId: id, messages: [], error: null });
    const chat = await api.getChat(id);
    if (get().activeChatId !== id) return; // user moved on meanwhile
    const { messages, ...meta } = chat;
    set({ messages, activeChat: meta });
    // Continue with the model this chat last used, if it's still installed.
    const key = keyOf(chat.provider, chat.model);
    if (key && findModel(get().catalog.models, key)) {
      set({ selectedModel: key, modelIsFallback: false });
    }
  },

  async deleteChat(id) {
    await api.deleteChat(id);
    set((s) => ({
      chats: s.chats.filter((c) => c.id !== id),
      ...(s.activeChatId === id
        ? { activeChatId: null, activeChat: null, messages: [] }
        : {}),
    }));
  },

  async renameChat(id, title) {
    const updated = await api.updateChat(id, { title });
    set((s) => ({
      chats: s.chats.map((c) => (c.id === id ? { ...c, ...updated } : c)),
      activeChat: s.activeChatId === id ? { ...s.activeChat, ...updated } : s.activeChat,
    }));
  },

  async togglePin(id) {
    const chat = get().chats.find((c) => c.id === id);
    await api.updateChat(id, { pinned: chat?.pinned ? 0 : 1 });
    get().refreshChats();
  },

  async setChatSystemPrompt(text) {
    const { activeChatId } = get();
    if (!activeChatId) {
      set({ draftChatSystem: text });
      return;
    }
    const updated = await api.updateChat(activeChatId, { system_prompt: text || null });
    set({ activeChat: updated });
  },

  // Removes the message and every reply branching off it; the server
  // answers with the branch to show next.
  /* ------------------------ long-term memory ------------------------ */
  async loadMemories() {
    try {
      const { memories, max } = await api.listMemories();
      set({ memories, memoryMax: max });
    } catch {
      /* keep previous list */
    }
  },

  async addMemory(content) {
    const memory = await api.addMemory(content);
    set((s) => ({ memories: [...s.memories, memory] }));
  },

  async updateMemory(id, content) {
    const memory = await api.updateMemory(id, content);
    set((s) => ({ memories: s.memories.map((m) => (m.id === id ? memory : m)) }));
  },

  async deleteMemory(id) {
    await api.deleteMemory(id);
    set((s) => ({ memories: s.memories.filter((m) => m.id !== id) }));
  },

  async clearMemories() {
    await api.clearMemories();
    set({ memories: [] });
  },

  /** Revert what an answer saved to / removed from memory. */
  async undoMemory(messageId) {
    try {
      const { memories } = await api.undoMemory(messageId);
      set((s) => ({
        memories,
        messages: s.messages.map((m) =>
          m.id === messageId && m.stats?.memory
            ? { ...m, stats: { ...m.stats, memory: { ...m.stats.memory, undone: true } } }
            : m,
        ),
      }));
      get().toast("Bellek değişikliği geri alındı");
    } catch (err) {
      get().toast(err.message, "error");
    }
  },

  /* ------------------------ knowledge base ------------------------ */
  async loadCollections() {
    try {
      set({ collections: await api.listCollections() });
    } catch {
      /* keep previous list */
    }
  },

  openLibrary() {
    set({ libraryOpen: true });
  },
  closeLibrary() {
    set({ libraryOpen: false });
    get().loadCollections();
  },

  /** Link the current (or not-yet-created) chat to a collection, or null to unlink. */
  async setChatCollection(collectionId) {
    const { activeChatId } = get();
    if (!activeChatId) {
      set({ draftCollectionId: collectionId });
      return;
    }
    const updated = await api.updateChat(activeChatId, { collection_id: collectionId });
    set({ activeChat: updated });
  },

  async deleteMessage(id) {
    const { streaming, activeChatId } = get();
    if (streaming || String(id).startsWith("tmp-")) return;
    try {
      const { messages } = await api.deleteMessage(id);
      if (get().activeChatId === activeChatId) set({ messages });
    } catch (err) {
      get().toast(`Silinemedi: ${err.message}`, "error");
    }
  },

  /* -------------------------- compaction ------------------------- */
  /** Context usage of the active branch for the selected model (or null). */
  contextUsage() {
    const { messages, catalog, selectedModel } = get();
    return contextUsage(messages, get().currentModel(), get().prefsFor(selectedModel), catalog.running);
  },

  /** Summarise the older part of the chat so it fits the model's context. */
  async compact({ auto = false } = {}) {
    const { activeChatId, streaming, compacting } = get();
    if (!activeChatId || streaming || compacting) return false;
    const params = get()._requestParams();
    set({ compacting: true });
    try {
      const { summary, messages } = await api.compactChat(activeChatId, {
        model: params.model,
        options: params.options,
        keepAlive: params.keepAlive,
      });
      if (get().activeChatId === activeChatId) set({ messages });
      const { beforeTokens, afterTokens } = summary.stats || {};
      const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
      get().toast(
        `${auto ? "Bağlam dolmak üzereydi — sohbet" : "Sohbet"} özetlendi (${k(beforeTokens)} → ~${k(afterTokens)} token)`,
      );
      return true;
    } catch (err) {
      get().toast(`Sıkıştırılamadı: ${err.message}`, "error");
      return false;
    } finally {
      set({ compacting: false });
    }
  },

  async uncompact(summaryId) {
    const { activeChatId, streaming } = get();
    if (!activeChatId || streaming) return;
    const { messages } = await api.uncompactChat(activeChatId, summaryId);
    if (get().activeChatId === activeChatId) set({ messages });
    get().toast("Özet kaldırıldı — model yine tüm geçmişi görecek");
  },

  /** Show a sibling version of a message (‹ 1/2 ›) and the branch under it. */
  async switchBranch(messageId) {
    const { streaming, activeChatId } = get();
    if (streaming || !activeChatId) return;
    const { messages } = await api.switchBranch(activeChatId, messageId);
    if (get().activeChatId === activeChatId) set({ messages });
  },

  // Re-read the active branch so new messages get their sibling info.
  async _reloadPath(chatId) {
    try {
      const chat = await api.getChat(chatId);
      if (get().activeChatId === chatId && !get().streaming) set({ messages: chat.messages });
    } catch {
      /* keep what we have */
    }
  },

  /* --------------------------- settings ---------------------------- */
  async setModel(key) {
    set({ selectedModel: key, savedModel: key, modelIsFallback: false });
    api.setSetting("selectedModel", key).catch(() => {});
  },

  updateSetting(key, value) {
    set((s) => ({ settings: { ...s.settings, [key]: value } }));
    if (APPEARANCE_KEYS.includes(key)) cacheAppearance(get().settings);
    const saved = api.setSetting(key, value).catch(() => {});
    if (key === "ollamaUrl") saved.then(() => get().refreshCatalog());
  },

  setModelPrefs(key, patch) {
    const current = get().modelPrefs[key] || {};
    const next = { ...current, ...patch };
    if (patch.options) next.options = { ...(current.options || {}), ...patch.options };
    // Drop cleared values so "default" really means "let the model decide".
    if (next.options) {
      for (const [k, v] of Object.entries(next.options)) {
        if (v === undefined || v === null || v === "") delete next.options[k];
      }
    }
    const modelPrefs = { ...get().modelPrefs, [key]: next };
    set({ modelPrefs });
    api.setSetting("modelPrefs", modelPrefs).catch(() => {});
  },

  resetModelPrefs(key) {
    const { [key]: removed, ...rest } = get().modelPrefs;
    const keepThink = removed?.think !== undefined ? { [key]: { think: removed.think } } : {};
    const modelPrefs = { ...rest, ...keepThink };
    set({ modelPrefs });
    api.setSetting("modelPrefs", modelPrefs).catch(() => {});
  },

  // The 💡 button: on/off, or cycles effort levels for models like gpt-oss.
  toggleThink() {
    const model = get().currentModel();
    if (!supports(model, "thinking")) return;
    const current = effectiveThink(model, get().prefsFor(model.key));
    let next;
    if (model.thinkLevels) {
      const levels = model.thinkLevels;
      next = levels[(levels.indexOf(current) + 1) % levels.length];
    } else {
      next = !current;
    }
    get().setModelPrefs(model.key, { think: next });
  },

  openSettings(tab) {
    set({ settingsOpen: true, ...(tab ? { settingsTab: tab } : {}) });
  },
  setSettingsTab(tab) {
    set({ settingsTab: tab });
  },
  closeSettings() {
    set({ settingsOpen: false });
  },
  openChatSettings() {
    set({ chatSettingsOpen: true });
  },
  closeChatSettings() {
    set({ chatSettingsOpen: false });
  },
  toggleSidebar() {
    const sidebarCollapsed = !get().sidebarCollapsed;
    writeLocal("atlas.sidebarCollapsed", sidebarCollapsed);
    set({ sidebarCollapsed });
  },

  async saveKey(provider, key) {
    await api.setKey(provider, key);
    set((s) => ({
      catalog: { ...s.catalog, keys: { ...s.catalog.keys, [provider]: true } },
    }));
  },

  async removeKey(provider) {
    await api.deleteKey(provider);
    set((s) => ({
      catalog: { ...s.catalog, keys: { ...s.catalog.keys, [provider]: false } },
    }));
  },

  /* ---------------------------- toasts ----------------------------- */
  toast(message, kind = "info") {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts, { id, message, kind }] }));
    setTimeout(() => get().dismissToast(id), kind === "error" ? 6000 : 3500);
  },
  dismissToast(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
  clearError() {
    set({ error: null });
  },

  /* -------------------------- attachments -------------------------- */
  async addFiles(fileList) {
    const { attachments, errors } = await readFiles(fileList);
    errors.forEach((e) => get().toast(e, "error"));
    if (attachments.length === 0) return;
    const model = get().currentModel();
    if (attachments.some((a) => a.type === "image") && model && !supports(model, "vision")) {
      get().toast(
        `${model.label} görselleri desteklemiyor — görsel destekli bir model seçin.`,
        "error",
      );
    }
    set((s) => ({ draftAttachments: [...s.draftAttachments, ...attachments] }));

    const chars = attachments.reduce((n, a) => n + (a.content?.length || 0), 0);
    const ctx = get().prefsFor(model?.key).options?.num_ctx || 8192;
    if (model?.local && chars / 4 > ctx * 0.7) {
      get().toast(
        `Eklenen metin ~${Math.round(chars / 4000)}k token; modelin bağlamını (${Math.round(ctx / 1000)}k) aşabilir. Parametrelerden num_ctx'i artırın.`,
        "error",
      );
    }
  },

  removeAttachment(index) {
    set((s) => ({ draftAttachments: s.draftAttachments.filter((_, i) => i !== index) }));
  },

  /* -------------------------- generation --------------------------- */
  stop() {
    const { abortFn } = get();
    abortFn?.();
    patchStreaming(set, (m) => ({
      ...m,
      id: m.realId || m.id,
      streaming: false,
      error: "aborted",
    }));
    set({ streaming: false, abortFn: null });
    // The server titles a stopped first exchange; pick that up.
    setTimeout(() => get().refreshChats().catch(() => {}), 400);
  },

  // Everything the server needs for a generation, derived from the selected
  // model and its saved preferences.
  _requestParams() {
    const { selectedModel, settings, activeChat, draftChatSystem } = get();
    const model = get().currentModel();
    const key = model?.key || selectedModel || get().catalog.defaultModel;
    const prefs = get().prefsFor(key);
    const chatSystem = activeChat ? activeChat.system_prompt : draftChatSystem;
    const system =
      chatSystem?.trim() || prefs.system?.trim() || settings.systemPrompt?.trim() || "";
    return {
      model: key,
      system: renderSystemPrompt(system, model) || undefined,
      think: effectiveThink(model, prefs),
      options: prefs.options || {},
      keepAlive: prefs.keepAlive || settings.keepAlive || undefined,
    };
  },

  // Kick off a stream. `payload` carries mode-specific fields.
  async _run(payload) {
    const params = get()._requestParams();

    // Append the assistant placeholder we'll stream into.
    set((s) => ({
      streaming: true,
      error: null,
      messages: [
        ...s.messages,
        {
          id: STREAM_ID,
          role: "assistant",
          content: "",
          thinking: "",
          model: params.model.slice(params.model.indexOf("/") + 1),
          provider: params.model.split("/")[0],
          input_tokens: 0,
          output_tokens: 0,
          cost: 0,
          streaming: true,
          startedAt: Date.now(),
        },
      ],
    }));

    const abort = streamChat(
      { ...payload, ...params },
      {
        onMeta: (meta) => {
          patchStreaming(set, (m) => ({
            ...m,
            realId: meta.assistantMessageId,
            provider: meta.provider,
            model: meta.model,
          }));
          // Swap the optimistic user message id for the real one.
          if (meta.userMessageId) {
            set((s) => {
              const msgs = [...s.messages];
              for (let i = msgs.length - 1; i >= 0; i--) {
                if (msgs[i].role === "user") {
                  msgs[i] = { ...msgs[i], id: meta.userMessageId };
                  break;
                }
              }
              return { messages: msgs };
            });
          }
        },
        onSources: (sources) => {
          patchStreaming(set, (m) => ({ ...m, sources }));
        },
        onNotice: (message) => get().toast(message, "error"),
        onThinking: (text) => {
          patchStreaming(set, (m) => ({
            ...m,
            thinking: (m.thinking || "") + text,
            thinkingStartedAt: m.thinkingStartedAt || Date.now(),
          }));
        },
        onDelta: (text) => {
          patchStreaming(set, (m) => ({
            ...m,
            content: m.content + text,
            thinkingEndedAt:
              m.thinkingStartedAt && !m.thinkingEndedAt ? Date.now() : m.thinkingEndedAt,
          }));
        },
        onUsage: ({ inputTokens, outputTokens, cost }) => {
          patchStreaming(set, (m) => ({
            ...m,
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            cost,
          }));
        },
        onTitle: (title) => {
          const id = payload.chatId;
          set((s) => ({
            chats: s.chats.map((c) => (c.id === id ? { ...c, title } : c)),
            activeChat:
              s.activeChatId === id && s.activeChat ? { ...s.activeChat, title } : s.activeChat,
          }));
        },
        onMemory: ({ messageId, memory }) => {
          set((s) => ({
            messages: s.messages.map((m) =>
              m.id === messageId ? { ...m, stats: { ...(m.stats || {}), memory } } : m,
            ),
          }));
        },
        onDone: (done) => {
          set((s) => ({
            streaming: false,
            abortFn: null,
            messages: s.messages.map((m) =>
              m.id === STREAM_ID
                ? {
                    ...m,
                    id: done.messageId,
                    content: done.content,
                    thinking: done.thinking || m.thinking,
                    input_tokens: done.inputTokens,
                    output_tokens: done.outputTokens,
                    cost: done.cost,
                    stats: done.stats,
                    sources: m.sources,
                    files: done.files || null,
                    streaming: false,
                  }
                : m,
            ),
          }));
          get().refreshChats();
          get().refreshRunning();
          get()._reloadPath(payload.chatId);
        },
        onError: (err) => {
          const code = err.code ? ` [${err.code}]` : "";
          const raw =
            err.rawMessage && err.rawMessage !== err.userMessage
              ? ` — ${String(err.rawMessage).slice(0, 260)}`
              : "";
          patchStreaming(set, (m) => ({
            ...m,
            id: m.realId || m.id,
            streaming: false,
            error: err.userMessage || err.message,
            errorDetail: `${code}${raw}`.trim() || null,
            retryable: err.retryable,
          }));
          set({ streaming: false, abortFn: null });
          if (err.code === "OLLAMA_OFFLINE") get().refreshCatalog();
        },
        // Final safety net: whatever happens, never leave the UI streaming.
        onClose: () => {
          if (get().streaming && get().messages.some((m) => m.id === STREAM_ID)) {
            patchStreaming(set, (m) => ({
              ...m,
              id: m.realId || m.id,
              streaming: false,
            }));
            set({ streaming: false, abortFn: null });
          }
        },
      },
    );

    set({ abortFn: abort });
  },

  async send(content) {
    const text = (content || "").trim();
    const attachments = get().draftAttachments;
    if ((!text && attachments.length === 0) || get().streaming || get().compacting) return false;

    const model = get().currentModel();
    if (!model) {
      get().toast("Önce bir model seçin.", "error");
      return false;
    }
    if (!get().catalog.keys[model.provider]) {
      get().toast(`${model.provider} için API anahtarı gerekli — Ayarlar'dan ekleyin.`, "error");
      return false;
    }
    if (attachments.some((a) => a.type === "image") && !supports(model, "vision")) {
      get().toast(`${model.label} görselleri desteklemiyor.`, "error");
      return false;
    }

    // Context nearly full → condense older messages before this one goes out,
    // instead of letting Ollama silently drop the start of the conversation.
    if (get().activeChatId && get().settings.autoCompact && model.local) {
      const usage = get().contextUsage();
      if (usage && usage.pct >= AUTO_COMPACT_AT) await get().compact({ auto: true });
    }

    let chatId = get().activeChatId;
    if (!chatId) {
      const chat = await api.createChat({
        model: model.id,
        provider: model.provider,
        system_prompt: get().draftChatSystem || null,
        collection_id: get().draftCollectionId || null,
      });
      chatId = chat.id;
      set((s) => ({
        chats: [chat, ...s.chats],
        activeChatId: chatId,
        activeChat: chat,
        draftChatSystem: "",
        draftCollectionId: null,
      }));
    }

    // Optimistic user message.
    set((s) => ({
      draftAttachments: [],
      messages: [
        ...s.messages,
        {
          id: `tmp-${Date.now()}`,
          role: "user",
          content: text,
          attachments,
          created_at: Date.now(),
        },
      ],
    }));

    get()._run({ chatId, content: text, attachments, mode: "send" });
    return true;
  },

  // Answer again from the point of `messageId` (default: the last answer).
  // The old answer stays as a sibling branch.
  async regenerate(messageId) {
    const { activeChatId, messages, streaming } = get();
    if (!activeChatId || streaming) return;
    let idx = messageId ? messages.findIndex((m) => m.id === messageId) : -1;
    if (idx === -1) {
      idx = messages.length;
      while (idx > 0 && messages[idx - 1].role === "assistant") idx--;
    }
    set({ messages: messages.slice(0, idx) });
    get()._run({
      chatId: activeChatId,
      mode: "regenerate",
      regenerateMessageId: messages[idx]?.role === "assistant" ? messages[idx].id : undefined,
    });
  },

  async editMessage(messageId, newContent) {
    const { activeChatId, messages, streaming } = get();
    if (!activeChatId || streaming) return;
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    // Show the branch up to the edited message with the new text; the old
    // version stays reachable through the ‹ › switcher.
    const kept = messages.slice(0, idx);
    kept.push({ ...messages[idx], id: `tmp-${Date.now()}`, content: newContent, branch: null });
    set({ messages: kept });
    get()._run({
      chatId: activeChatId,
      content: newContent,
      mode: "edit",
      editMessageId: messageId,
    });
  },
}));
