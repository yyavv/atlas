import { Router } from "express";
import { Chats, Messages, Usage, Settings, Files } from "../database/repositories.js";
import { createProvider, providerLabel } from "../providers/index.js";
import {
  resolveModel,
  estimateCost,
  defaultStaticModel,
} from "../providers/models.js";
import { chatOnce } from "../providers/ollamaClient.js";
import { searchCollection, buildContext } from "../documents/search.js";
import { sanitizeOptions } from "../chat/options.js";
import { conversationFor, summaryContext } from "../chat/compact.js";
import { memoryContext, rememberFrom } from "../chat/memory.js";
import { FILE_INSTRUCTIONS, parseFileBlocks, renderFile } from "../files/index.js";

const router = Router();

function sse(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function deriveTitle(text) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 48 ? clean.slice(0, 48).trimEnd() + "…" : clean;
}

/* ------------------------- request sanitising ------------------------- */

// Only send `think` to models that support it — Ollama rejects it otherwise.
function resolveThink(model, think) {
  if (!model.capabilities?.includes("thinking")) return undefined;
  if (model.thinkLevels) {
    return model.thinkLevels.includes(think) ? think : "medium";
  }
  return think === undefined ? undefined : Boolean(think);
}

function sanitizeAttachments(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((a) => {
      if (a?.type === "image" && typeof a.data === "string") {
        return {
          type: "image",
          name: String(a.name || "image"),
          mime: String(a.mime || "image/png"),
          data: a.data.replace(/^data:[^;]+;base64,/, ""),
        };
      }
      if (a?.type === "text" && typeof a.content === "string") {
        return {
          type: "text",
          name: String(a.name || "file.txt"),
          content: a.content,
          ...(a.kind === "pdf" ? { kind: "pdf", pages: Number(a.pages) || null } : {}),
        };
      }
      return null;
    })
    .filter(Boolean);
}

/* ---------------------------- titles ---------------------------- */

function cleanTitle(raw = "") {
  let t = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  if (!t) return null;
  t = t
    .replace(/^(title|başlık)\s*:\s*/i, "")
    .replace(/[*_`#]/g, "")
    .replace(/^["'“”«»]+|["'“”«».]+$/g, "")
    .trim();
  if (!t) return null;
  return t.length > 60 ? t.slice(0, 60).trimEnd() + "…" : t;
}

// Ask the local model itself for a short title. Reuses the chat's num_ctx so
// Ollama doesn't reload the model with a different context size.
async function generateTitle({ model, think, options, keepAlive, userText, answer }) {
  if (model.provider !== "ollama") return null;
  const prompt =
    "Write a concise title (2-6 words) for the conversation below. " +
    "Use the same language the user wrote in. Reply with the title only — " +
    "no quotes, no punctuation at the end.\n\n" +
    `User: ${userText.slice(0, 1200)}\n\nAssistant: ${answer.slice(0, 800)}`;
  const raw = await chatOnce({
    model: model.id,
    think: think === undefined ? undefined : model.thinkLevels ? "low" : false,
    messages: [{ role: "user", content: prompt }],
    options: {
      temperature: 0.3,
      num_predict: model.thinkLevels ? 256 : 32,
      ...(options.num_ctx ? { num_ctx: options.num_ctx } : {}),
    },
    keepAlive,
    timeoutMs: 45000,
  });
  return cleanTitle(raw);
}

/* ---------------------------- files ---------------------------- */

// ```file:name.ext blocks in the answer → real files (pdf, docx, xlsx…).
// A block that fails to render is listed with its error instead.
async function createFiles(chatId, messageId, text) {
  const blocks = parseFileBlocks(text);
  if (!blocks.length) return null;
  const out = [];
  for (const block of blocks) {
    try {
      const file = await renderFile(block.name, block.content);
      out.push(Files.create({ chatId, messageId, ...file }));
    } catch (err) {
      console.warn("[files]", block.name, err.message);
      out.push({ name: block.name, error: "Dosya oluşturulamadı: " + err.message });
    }
  }
  return out;
}

/* ------------------------- knowledge base ------------------------- */

// What to search the documents for: the latest user message, plus the one
// before it when the latest is a short follow-up ("peki ya 2. madde?").
function retrievalQuery(history) {
  const users = history.filter((m) => m.role === "user" && m.content?.trim());
  const last = users[users.length - 1]?.content || "";
  const prev = users[users.length - 2]?.content;
  return last.length < 60 && prev ? `${prev}\n${last}` : last;
}

/* ---------------------------- errors ---------------------------- */

function tryParseEmbeddedJson(message = "") {
  const start = message.indexOf("{");
  if (start === -1) return null;
  try {
    return JSON.parse(message.slice(start));
  } catch {
    return null;
  }
}

function classifyProviderError(err, provider, model, debug = null) {
  const status =
    Number(err?.status || err?.statusCode || err?.response?.status || 0) ||
    null;
  const embedded = tryParseEmbeddedJson(String(err?.message || ""));
  const providerType = embedded?.error?.type || err?.error?.type || null;
  const providerMessage =
    embedded?.error?.message ||
    err?.error?.message ||
    err?.message ||
    "Unknown provider error";
  const requestId = embedded?.request_id || err?.request_id || null;
  const label = providerLabel(provider);

  // Defaults
  let code = "UPSTREAM_ERROR";
  let retryable = false;
  let message =
    "Sağlayıcıdan beklenmeyen bir hata alındı. Lütfen tekrar deneyin.";
  const lowered = String(providerMessage || "").toLowerCase();

  if (err?.code === "OLLAMA_OFFLINE") {
    code = "OLLAMA_OFFLINE";
    retryable = true;
    message =
      "Ollama'ya bağlanılamadı. Ollama'nın çalıştığından emin olun (`ollama serve`) ve adresi Ayarlar > Ollama bölümünden kontrol edin.";
  } else if (err?.code === "NO_API_KEY") {
    code = "NO_API_KEY";
    message = `${label} için API anahtarı yok. Ayarlar > API Anahtarları bölümünden ekleyin.`;
  } else if (/does not support thinking/.test(lowered)) {
    code = "THINKING_UNSUPPORTED";
    message =
      "Bu model düşünme (thinking) modunu desteklemiyor. Ampul butonunu kapatıp tekrar deneyin.";
  } else if (/does not support (images|vision)|image input/.test(lowered)) {
    code = "VISION_UNSUPPORTED";
    message = "Bu model görsel girdiyi desteklemiyor. Görsel destekli bir model seçin.";
  } else if (
    /out of memory|insufficient memory|requires more system memory|cudamalloc|failed to allocate/.test(
      lowered,
    )
  ) {
    code = "OUT_OF_MEMORY";
    message =
      "Model için yeterli bellek yok. Daha küçük bir model/kuantizasyon seçin ya da bağlam uzunluğunu (num_ctx) düşürün.";
  } else if (
    provider === "ollama" &&
    (status === 404 || /not found|try pulling/.test(lowered))
  ) {
    code = "MODEL_NOT_FOUND";
    message = `"${model}" modeli Ollama'da bulunamadı. Ayarlar > Ollama bölümünden indirin ya da \`ollama pull ${model}\` çalıştırın.`;
  } else if (status === 400) {
    code = "BAD_REQUEST";
    message =
      "İstek formatı sağlayıcı tarafından reddedildi (Bad Request). Model, mesaj veya sistem prompt içeriğini kontrol edin.";

    if (
      /model/.test(lowered) &&
      /invalid|unknown|not found|does not exist|unsupported/.test(lowered)
    ) {
      code = "INVALID_MODEL";
      message =
        "Seçilen model kimliği sağlayıcı tarafından geçersiz bulundu. Model adını güncelleyin.";
    } else if (
      /messages/.test(lowered) &&
      /at least|required|empty|must include/.test(lowered)
    ) {
      code = "EMPTY_MESSAGES";
      message =
        "Sağlayıcı en az bir geçerli mesaj bekliyor. Mesaj içeriğinin boş olmadığını kontrol edin.";
    } else if (
      /system/.test(lowered) &&
      /invalid|string|format|required/.test(lowered)
    ) {
      code = "INVALID_SYSTEM_PROMPT";
      message =
        "System prompt formatı geçersiz. System alanı düz metin (string) olmalı.";
    } else if (
      /too long|context length|max context|token limit/.test(lowered)
    ) {
      code = "CONTEXT_TOO_LONG";
      message =
        "İstek bağlamı model limitini aşıyor. Mesaj geçmişini kısaltıp tekrar deneyin.";
    }
  } else if (status === 401 || providerType === "authentication_error") {
    code = "INVALID_API_KEY";
    message = `API anahtarı geçersiz görünüyor. Ayarlar > API Anahtarları bölümünden ${label} anahtarını yeniden girin.`;
  } else if (status === 402 || /quota|credit|billing/i.test(providerMessage)) {
    code = "QUOTA_EXCEEDED";
    message = `Kota veya kredi limiti dolmuş görünüyor. ${label} hesabınızın quota/billing durumunu kontrol edin.`;
  } else if (status === 403) {
    code = "FORBIDDEN";
    message =
      "Bu anahtarın bu model için yetkisi yok (Forbidden). Farklı model deneyin veya hesap izinlerini kontrol edin.";
  } else if (
    status === 404 ||
    /model.*not found|not_found_error/i.test(providerMessage)
  ) {
    code = "MODEL_NOT_FOUND";
    message =
      "Seçilen model sağlayıcıda bulunamadı. Model listesini güncelleyip tekrar deneyin.";
  } else if (status === 429 || providerType === "rate_limit_error") {
    code = "RATE_LIMITED";
    retryable = true;
    message =
      "Çok fazla istek gönderildi (Rate Limit). Birkaç saniye sonra tekrar deneyin.";
  } else if (status >= 500) {
    code = "PROVIDER_UNAVAILABLE";
    retryable = true;
    message =
      provider === "ollama"
        ? "Ollama bir hata döndürdü. Model yüklenirken sorun olmuş olabilir; tekrar deneyin."
        : "Sağlayıcı tarafında geçici bir sorun var. Biraz sonra tekrar deneyin.";
  } else if (err?.name === "AbortError") {
    code = "ABORTED";
    message = "İstek iptal edildi.";
  } else if (
    /timeout|network|fetch|socket|econn|etimedout/i.test(
      String(err?.message || ""),
    )
  ) {
    code = "NETWORK_ERROR";
    retryable = true;
    message =
      "Ağ bağlantısında bir sorun oluştu. Bağlantınızı kontrol edip tekrar deneyin.";
  }

  return {
    code,
    status,
    provider,
    providerType,
    retryable,
    message,
    rawMessage: providerMessage,
    requestId,
    debug,
  };
}

/**
 * POST /api/chat/stream  (Server-Sent Events)
 *
 * body: {
 *   chatId: string,
 *   content?: string,          // new user message text
 *   attachments?: Array,       // [{ type: 'image', name, mime, data } | { type: 'text', name, content }]
 *   model?: string,            // catalog key, e.g. "ollama/gemma3:12b"
 *   system?: string,
 *   think?: boolean | 'low' | 'medium' | 'high',
 *   options?: object,          // temperature, top_p, top_k, num_ctx, num_predict, …
 *   keepAlive?: string,        // Ollama keep_alive, e.g. "5m", "-1"
 *   mode?: 'send' | 'regenerate' | 'edit',
 *   editMessageId?: string,        // edit: the user message being rewritten
 *   regenerateMessageId?: string,  // regenerate: the answer to redo (default: last)
 * }
 *
 * Edits and regenerations never delete anything: they add a sibling in the
 * conversation tree and make the new branch active.
 *
 * Events: meta, sources, notice, thinking, delta, usage, done (+ files), title, memory, error.
 */
router.post("/stream", async (req, res) => {
  const {
    chatId,
    content,
    attachments: rawAttachments,
    model: modelKey,
    system,
    think: rawThink,
    options: rawOptions,
    keepAlive,
    mode = "send",
    editMessageId,
    regenerateMessageId,
  } = req.body || {};

  const chat = Chats.get(chatId);
  if (!chat) return res.status(404).json({ error: "Chat not found" });

  const model = (modelKey && (await resolveModel(modelKey))) || defaultStaticModel();
  const think = resolveThink(model, rawThink);
  const options = sanitizeOptions(rawOptions);
  const attachments = sanitizeAttachments(rawAttachments);
  const keepAliveValue =
    model.provider === "ollama" && typeof keepAlive === "string" && keepAlive.trim()
      ? keepAlive.trim()
      : undefined;

  // Work out where the new answer hangs in the conversation tree.
  let userMessage = null;
  let answerParentId = null;
  try {
    const path = Messages.path(chatId);
    if (mode === "edit" && editMessageId) {
      const target = Messages.get(editMessageId);
      // Keep the original attachments when an edit doesn't send new ones.
      const keptAttachments = rawAttachments ? attachments : target?.attachments;
      userMessage = Messages.create({
        chatId,
        parentId: target?.parent_id ?? null,
        role: "user",
        content: content ?? "",
        attachments: keptAttachments,
      });
    } else if (mode === "regenerate") {
      const target =
        (regenerateMessageId && Messages.get(regenerateMessageId)) ||
        [...path].reverse().find((m) => m.role === "assistant");
      // No answer to redo (e.g. it was deleted) → answer the last message.
      answerParentId = target ? target.parent_id : path[path.length - 1]?.id ?? null;
    } else {
      userMessage = Messages.create({
        chatId,
        parentId: path[path.length - 1]?.id ?? null,
        role: "user",
        content: content ?? "",
        attachments,
      });
    }
    if (userMessage) answerParentId = userMessage.id;
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  // Persist chosen model on the chat.
  Chats.update(chatId, { model: model.id, provider: model.provider });

  // Open the SSE stream.
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();

  // Assistant placeholder we'll fill in as tokens arrive; it becomes the
  // visible end of the conversation right away.
  const assistant = Messages.create({
    chatId,
    parentId: answerParentId,
    role: "assistant",
    content: "",
    provider: model.provider,
    model: model.id,
  });
  Chats.update(chatId, { active_leaf_id: assistant.id });

  sse(res, "meta", {
    userMessageId: userMessage?.id || null,
    assistantMessageId: assistant.id,
    model: model.id,
    modelKey: model.key,
    provider: model.provider,
    think: think ?? null,
  });

  // Abort only when the client actually disconnects.
  // Using req.close here is incorrect for SSE because it can fire once the
  // request body is fully read, which would prematurely cancel generation.
  const controller = new AbortController();
  req.on("aborted", () => controller.abort());
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });

  // The branch leading to this answer, as the model should see it: after a
  // compaction, a summary plus the messages it doesn't cover. Failed/empty
  // answers are skipped — models reject empty assistant turns.
  const { summary: compacted, messages: history } = conversationFor(
    Messages.pathTo(chatId, answerParentId),
  );
  const requestDebug = {
    model: model.id,
    provider: model.provider,
    think: think ?? null,
    options,
    hasSystem:
      typeof system === "string" ? system.trim().length > 0 : Boolean(system),
    messageCount: history.length,
    emptyContentCount: history.filter(
      (m) => typeof m.content === "string" && !m.content.trim(),
    ).length,
  };
  let acc = "";
  let thinkingAcc = "";

  // Chat linked to a knowledge-base collection → retrieve relevant excerpts
  // and hand them to the model along with the system prompt.
  let systemPrompt =
    [
      typeof system === "string" ? system.trim() : "",
      memoryContext(),
      Settings.get("fileCreation", true) ? FILE_INSTRUCTIONS : "",
      compacted ? summaryContext(compacted) : "",
    ]
      .filter(Boolean)
      .join("\n\n") || undefined;
  let sources = null;
  if (chat.collection_id) {
    try {
      const found = await searchCollection(chat.collection_id, retrievalQuery(history));
      sources = found.map((s) => ({ ...s, text: s.text.slice(0, 1200) }));
      if (found.length) {
        systemPrompt = [systemPrompt, buildContext(found)].filter(Boolean).join("\n\n");
      }
      sse(res, "sources", { sources });
    } catch (err) {
      const missing = err.status === 404 || /not found/i.test(err.message || "");
      sse(res, "notice", {
        message: missing
          ? "Belge araması yapılamadı: koleksiyonun embedding modeli Ollama'da yüklü değil. Bilgi Bankası'ndan indirin."
          : `Belge araması yapılamadı: ${err.message}`,
      });
    }
  }

  try {
    const provider = createProvider(model.provider);
    const result = await provider.streamChat({
      model: model.id,
      system: systemPrompt,
      messages: history.map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments,
      })),
      think,
      options,
      keepAlive: keepAliveValue,
      signal: controller.signal,
      onThinking: (delta) => {
        thinkingAcc += delta;
        sse(res, "thinking", { text: delta });
      },
      onDelta: (delta) => {
        acc += delta;
        sse(res, "delta", { text: delta });
      },
    });

    const { inputTokens, outputTokens, stats } = result;
    const cost = estimateCost(model, inputTokens, outputTokens);
    const files = await createFiles(chatId, assistant.id, acc);
    Messages.update(assistant.id, {
      content: acc,
      thinking: thinkingAcc || null,
      inputTokens,
      outputTokens,
      cost,
      stats,
      ...(sources ? { sources } : {}),
      ...(files ? { files } : {}),
    });
    Usage.record({
      provider: model.provider,
      model: model.id,
      inputTokens,
      outputTokens,
      cost,
    });

    sse(res, "usage", { inputTokens, outputTokens, cost });
    sse(res, "done", {
      messageId: assistant.id,
      content: acc,
      thinking: thinkingAcc,
      inputTokens,
      outputTokens,
      cost,
      stats,
      files,
    });

    // Auto-title on the first exchange: instant fallback, then (for local
    // models) a nicer one written by the model itself.
    if ((chat.title === "New chat" || !chat.title) && userMessage) {
      const quick = deriveTitle(userMessage.content || attachments[0]?.name || "");
      Chats.update(chatId, { title: quick });
      sse(res, "title", { title: quick });

      if (Settings.get("autoTitle", true) && acc.trim()) {
        try {
          const better = await generateTitle({
            model,
            think,
            options,
            keepAlive: keepAliveValue,
            userText: userMessage.content || "",
            answer: acc,
          });
          if (better) {
            Chats.update(chatId, { title: better });
            sse(res, "title", { title: better });
          }
        } catch {
          /* keep the quick title */
        }
      }
    }

    // Long-term memory: anything in the user's message worth keeping?
    if (userMessage?.content && acc.trim() && !controller.signal.aborted) {
      try {
        const memory = await rememberFrom({
          model,
          chatId,
          userText: userMessage.content,
          answer: acc,
          options,
          keepAlive: keepAliveValue,
        });
        if (memory) {
          Messages.update(assistant.id, { stats: { ...(stats || {}), memory } });
          sse(res, "memory", { messageId: assistant.id, memory });
        }
      } catch (err) {
        console.warn("[memory]", err.message);
      }
    }
  } catch (err) {
    const aborted = controller.signal.aborted;
    const clientError = classifyProviderError(
      err,
      model.provider,
      model.id,
      requestDebug,
    );
    // Persist whatever we streamed so partial answers aren't lost.
    Messages.update(assistant.id, {
      content: acc,
      thinking: thinkingAcc || null,
      error: aborted ? "aborted" : clientError.message,
      ...(sources ? { sources } : {}),
    });
    // Still give a stopped/failed first exchange a recognisable title.
    if ((chat.title === "New chat" || !chat.title) && userMessage?.content) {
      const quick = deriveTitle(userMessage.content);
      Chats.update(chatId, { title: quick });
      sse(res, "title", { title: quick });
    }
    if (!aborted) {
      sse(res, "error", clientError);
    }
  } finally {
    res.end();
  }
});

export default router;
