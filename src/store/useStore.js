import { create } from "zustand";
import { api, waitForLocalServer } from "../services/api.js";
import { streamChat } from "../services/stream.js";

const STREAM_ID = "__streaming__";

// Replace the in-flight assistant placeholder via a mutator function.
function patchStreaming(set, mutate) {
  set((s) => ({
    messages: s.messages.map((m) => (m.id === STREAM_ID ? mutate(m) : m)),
  }));
}

export const useStore = create((set, get) => ({
  /* ----------------------------- state ----------------------------- */
  chats: [],
  activeChatId: null,
  messages: [],
  catalog: { models: [], providers: [], keys: {}, defaultModel: "" },
  selectedModel: null,
  systemPrompt: "",
  searchQuery: "",
  streaming: false,
  abortFn: null,
  settingsOpen: false,
  sidebarCollapsed: false,
  ready: false,
  error: null,

  /* ----------------------------- init ------------------------------ */
  async init() {
    try {
      set({ ready: true });
      await waitForLocalServer({ retries: 20, delayMs: 250 });
      const [catalog, settings, chats] = await Promise.all([
        api.getCatalog(),
        api.getSettings(),
        api.listChats(),
      ]);
      set({
        catalog,
        chats,
        selectedModel: settings.selectedModel || catalog.defaultModel,
        systemPrompt: settings.systemPrompt || "",
        ready: true,
      });
    } catch (err) {
      set({ error: `Cannot reach local server: ${err.message}`, ready: true });
    }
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
    set({ activeChatId: null, messages: [], error: null });
  },

  async selectChat(id) {
    if (id === get().activeChatId) return;
    if (get().streaming) get().stop();
    set({ activeChatId: id, messages: [], error: null });
    const chat = await api.getChat(id);
    set({ messages: chat.messages, activeChatId: id });
  },

  async deleteChat(id) {
    await api.deleteChat(id);
    set((s) => ({
      chats: s.chats.filter((c) => c.id !== id),
      ...(s.activeChatId === id ? { activeChatId: null, messages: [] } : {}),
    }));
  },

  async renameChat(id, title) {
    const updated = await api.updateChat(id, { title });
    set((s) => ({
      chats: s.chats.map((c) => (c.id === id ? { ...c, ...updated } : c)),
    }));
  },

  async togglePin(id) {
    const chat = get().chats.find((c) => c.id === id);
    await api.updateChat(id, { pinned: chat?.pinned ? 0 : 1 });
    get().refreshChats();
  },

  /* --------------------------- settings ---------------------------- */
  async setModel(modelId) {
    set({ selectedModel: modelId });
    api.setSetting("selectedModel", modelId).catch(() => {});
    const { activeChatId } = get();
    if (activeChatId)
      api.updateChat(activeChatId, { model: modelId }).catch(() => {});
  },

  async setSystemPrompt(text) {
    set({ systemPrompt: text });
    api.setSetting("systemPrompt", text).catch(() => {});
  },

  openSettings() {
    set({ settingsOpen: true });
  },
  closeSettings() {
    set({ settingsOpen: false });
  },
  toggleSidebar() {
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
  },

  async saveKey(provider, key) {
    await api.setKey(provider, key);
    set((s) => ({
      catalog: { ...s.catalog, keys: { ...s.catalog.keys, [provider]: true } },
    }));
  },

  async removeKey(provider) {
    await api.deleteKey(provider);
    set((s) => {
      const keys = { ...s.catalog.keys };
      delete keys[provider];
      return { catalog: { ...s.catalog, keys } };
    });
  },

  /* -------------------------- generation --------------------------- */
  stop() {
    const { abortFn } = get();
    abortFn?.();
    patchStreaming(set, (m) => ({
      ...m,
      id: m.realId || m.id,
      streaming: false,
    }));
    set({ streaming: false, abortFn: null });
  },

  // Kick off a stream. `payload` carries mode-specific fields.
  async _run(payload) {
    const { selectedModel, systemPrompt } = get();
    const model = selectedModel || get().catalog.defaultModel;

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
          model,
          provider: null,
          input_tokens: 0,
          output_tokens: 0,
          cost: 0,
          streaming: true,
        },
      ],
    }));

    const abort = streamChat(
      { ...payload, model, system: systemPrompt || undefined },
      {
        onMeta: (meta) => {
          patchStreaming(set, (m) => ({
            ...m,
            realId: meta.assistantMessageId,
            provider: meta.provider,
          }));
        },
        onDelta: (text) => {
          patchStreaming(set, (m) => ({ ...m, content: m.content + text }));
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
          const id = get().activeChatId;
          set((s) => ({
            chats: s.chats.map((c) => (c.id === id ? { ...c, title } : c)),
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
                    input_tokens: done.inputTokens,
                    output_tokens: done.outputTokens,
                    cost: done.cost,
                    streaming: false,
                  }
                : m,
            ),
          }));
          get().refreshChats();
        },
        onError: (err) => {
          const code = err.code ? ` [${err.code}]` : "";
          const request = err.requestId ? ` (request: ${err.requestId})` : "";
          const raw =
            err.rawMessage && err.rawMessage !== err.userMessage
              ? ` | Detay: ${String(err.rawMessage).slice(0, 260)}`
              : "";
          const debug = err.debug
            ? ` | Debug: model=${err.debug.model}, messages=${err.debug.messageCount}, nonString=${err.debug.nonStringContentCount}, empty=${err.debug.emptyContentCount}, systemType=${err.debug.systemType}`
            : "";
          const display = `${err.userMessage || err.message}${code}${request}${raw}${debug}`;
          patchStreaming(set, (m) => ({
            ...m,
            id: m.realId || m.id,
            streaming: false,
            error: err.userMessage || err.message,
          }));
          set({ streaming: false, abortFn: null, error: display });
        },
        // Final safety net: whatever happens, never leave the UI streaming.
        onClose: () => {
          if (get().streaming) {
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
    const text = content.trim();
    if (!text || get().streaming) return;

    let chatId = get().activeChatId;
    if (!chatId) {
      const chat = await api.createChat({ model: get().selectedModel });
      chatId = chat.id;
      set((s) => ({ chats: [chat, ...s.chats], activeChatId: chatId }));
    }

    // Optimistic user message.
    set((s) => ({
      messages: [
        ...s.messages,
        {
          id: `tmp-${Date.now()}`,
          role: "user",
          content: text,
          created_at: Date.now(),
        },
      ],
    }));

    get()._run({ chatId, content: text, mode: "send" });
  },

  async regenerate() {
    const { activeChatId, messages, streaming } = get();
    if (!activeChatId || streaming) return;
    // Drop trailing assistant message in the UI.
    const trimmed = [...messages];
    while (trimmed.length && trimmed[trimmed.length - 1].role === "assistant")
      trimmed.pop();
    set({ messages: trimmed });
    get()._run({ chatId: activeChatId, mode: "regenerate" });
  },

  async editMessage(messageId, newContent) {
    const { activeChatId, messages, streaming } = get();
    if (!activeChatId || streaming) return;
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    // Keep everything up to the edited message; replace its content.
    const kept = messages.slice(0, idx);
    kept.push({ ...messages[idx], content: newContent });
    set({ messages: kept });
    get()._run({
      chatId: activeChatId,
      content: newContent,
      mode: "edit",
      editMessageId: messageId,
    });
  },
}));
