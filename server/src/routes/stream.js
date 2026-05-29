import { Router } from "express";
import { Chats, Messages, Usage } from "../database/repositories.js";
import { createProvider } from "../providers/index.js";
import { getModel, estimateCost, defaultModel } from "../providers/models.js";

const router = Router();

function sse(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function deriveTitle(text) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  return clean.length > 48 ? clean.slice(0, 48).trimEnd() + "…" : clean;
}

function tryParseEmbeddedJson(message = "") {
  const start = message.indexOf("{");
  if (start === -1) return null;
  try {
    return JSON.parse(message.slice(start));
  } catch {
    return null;
  }
}

function classifyProviderError(err, provider, debug = null) {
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

  // Defaults
  let code = "UPSTREAM_ERROR";
  let retryable = false;
  let message =
    "Sağlayıcıdan beklenmeyen bir hata alındı. Lütfen tekrar deneyin.";
  const lowered = String(providerMessage || "").toLowerCase();

  if (status === 400) {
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
    message =
      "API anahtarı geçersiz görünüyor. Ayarlar > API Keys bölümünden Anthropic anahtarını yeniden girin.";
  } else if (status === 402 || /quota|credit|billing/i.test(providerMessage)) {
    code = "QUOTA_EXCEEDED";
    message =
      "Kota veya kredi limiti dolmuş görünüyor. Anthropic hesabınızın quota/billing durumunu kontrol edin.";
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
      "Sağlayıcı tarafında geçici bir sorun var. Biraz sonra tekrar deneyin.";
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
      "Ağ bağlantısında bir sorun oluştu. İnternet bağlantınızı kontrol edip tekrar deneyin.";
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
 *   model?: string,
 *   system?: string,
 *   mode?: 'send' | 'regenerate' | 'edit',
 *   editMessageId?: string,    // when mode === 'edit'
 * }
 */
router.post("/stream", async (req, res) => {
  const {
    chatId,
    content,
    model: modelId,
    system,
    mode = "send",
    editMessageId,
  } = req.body || {};

  const chat = Chats.get(chatId);
  if (!chat) return res.status(404).json({ error: "Chat not found" });

  const model = getModel(modelId) || defaultModel();

  // Resolve / mutate history depending on the requested mode.
  let userMessage = null;
  try {
    if (mode === "edit" && editMessageId) {
      const target = Messages.get(editMessageId);
      if (target) {
        Messages.removeFrom(chatId, target.created_at);
      }
      userMessage = Messages.create({
        chatId,
        role: "user",
        content: content ?? "",
      });
    } else if (mode === "regenerate") {
      // Drop trailing assistant message(s) so we re-answer the last user turn.
      const history = Messages.listByChat(chatId);
      for (let i = history.length - 1; i >= 0; i--) {
        if (history[i].role === "assistant") Messages.remove(history[i].id);
        else break;
      }
    } else {
      userMessage = Messages.create({
        chatId,
        role: "user",
        content: content ?? "",
      });
    }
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

  // Assistant placeholder we'll fill in as tokens arrive.
  const assistant = Messages.create({
    chatId,
    role: "assistant",
    content: "",
    provider: model.provider,
    model: model.id,
  });

  sse(res, "meta", {
    userMessageId: userMessage?.id || null,
    assistantMessageId: assistant.id,
    model: model.id,
    provider: model.provider,
  });

  // Abort only when the client actually disconnects.
  // Using req.close here is incorrect for SSE because it can fire once the
  // request body is fully read, which would prematurely cancel generation.
  const controller = new AbortController();
  req.on("aborted", () => controller.abort());
  res.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });

  const history = Messages.listByChat(chatId).filter(
    (m) => m.id !== assistant.id,
  );
  const requestDebug = {
    model: model.id,
    provider: model.provider,
    hasSystem:
      typeof system === "string" ? system.trim().length > 0 : Boolean(system),
    systemType: typeof system,
    messageCount: history.length,
    roles: history.map((m) => m.role),
    nonStringContentCount: history.filter((m) => typeof m.content !== "string")
      .length,
    emptyContentCount: history.filter(
      (m) => typeof m.content === "string" && !m.content.trim(),
    ).length,
  };
  let acc = "";

  try {
    const provider = createProvider(model.provider);
    const { inputTokens, outputTokens } = await provider.streamChat({
      model: model.id,
      system: system || undefined,
      messages: history.map((m) => ({ role: m.role, content: m.content })),
      signal: controller.signal,
      onDelta: (delta) => {
        acc += delta;
        sse(res, "delta", { text: delta });
      },
    });

    const cost = estimateCost(model.id, inputTokens, outputTokens);
    Messages.update(assistant.id, {
      content: acc,
      inputTokens,
      outputTokens,
      cost,
    });
    Usage.record({
      provider: model.provider,
      model: model.id,
      inputTokens,
      outputTokens,
      cost,
    });

    // Auto-title on the first exchange.
    let newTitle;
    if ((chat.title === "New chat" || !chat.title) && userMessage) {
      newTitle = deriveTitle(userMessage.content);
      Chats.update(chatId, { title: newTitle });
      sse(res, "title", { title: newTitle });
    }

    sse(res, "usage", { inputTokens, outputTokens, cost });
    sse(res, "done", {
      messageId: assistant.id,
      content: acc,
      inputTokens,
      outputTokens,
      cost,
    });
  } catch (err) {
    const aborted = controller.signal.aborted;
    const clientError = classifyProviderError(
      err,
      model.provider,
      requestDebug,
    );
    // Persist whatever we streamed so partial answers aren't lost.
    Messages.update(assistant.id, {
      content: acc,
      error: aborted ? "aborted" : clientError.message,
    });
    if (!aborted) {
      sse(res, "error", {
        message: clientError.message,
        code: clientError.code,
        status: clientError.status,
        provider: clientError.provider,
        providerType: clientError.providerType,
        retryable: clientError.retryable,
        rawMessage: clientError.rawMessage,
        requestId: clientError.requestId,
        debug: clientError.debug,
      });
    }
  } finally {
    res.end();
  }
});

export default router;
