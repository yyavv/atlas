// Streaming client for POST /api/chat/stream.
//
// Uses fetch + ReadableStream to parse Server-Sent Events. Returns an
// abort() function so the UI can stop generation mid-flight.

import { authHeaders, checkAuthLost } from "./api.js";

const DEFAULT_SERVER_ORIGIN = "http://127.0.0.1:4000";
const STREAM_URL = import.meta.env.DEV
  ? "/api/chat/stream"
  : `${DEFAULT_SERVER_ORIGIN}/api/chat/stream`;

export function streamChat(payload, handlers = {}) {
  const controller = new AbortController();
  const state = { finished: false }; // set once a terminal (done/error) event arrives

  const run = async () => {
    const res = await fetch(STREAM_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      let message = res.statusText;
      let payload;
      try {
        payload = await res.json();
        message = payload.error || message;
      } catch {
        /* ignore */
      }
      state.finished = true;
      if (checkAuthLost(res.status, payload?.code)) return;
      handlers.onError?.(
        buildStreamError({
          message,
          code: statusToCode(res.status),
          status: res.status,
          rawMessage: payload?.error,
        }),
      );
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // SSE frames are separated by a blank line.
      let idx;
      while ((idx = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        dispatch(frame, handlers, state);
      }
    }
  };

  run()
    .catch((err) => {
      if (err.name === "AbortError") return; // user stopped — handled by caller
      if (!state.finished) {
        state.finished = true;
        handlers.onError?.(
          buildStreamError({ message: err.message, rawMessage: err.message }),
        );
      }
    })
    .finally(() => {
      // The connection ended without a done/error event (e.g. server crash or
      // dropped connection) — don't leave the UI stuck "Thinking…".
      if (!state.finished && !controller.signal.aborted) {
        state.finished = true;
        handlers.onError?.(
          buildStreamError({
            code: "CONNECTION_CLOSED",
            message:
              "Bağlantı yanıt tamamlanmadan kapandı. Lütfen tekrar deneyin.",
            rawMessage: "Connection closed before a response was received.",
            retryable: true,
          }),
        );
      }
      handlers.onClose?.();
    });

  return () => controller.abort();
}

function dispatch(frame, handlers, state) {
  let event = "message";
  let data = "";
  for (const line of frame.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data += line.slice(5).trim();
  }
  if (!data) return;

  let parsed;
  try {
    parsed = JSON.parse(data);
  } catch {
    return;
  }

  switch (event) {
    case "meta":
      handlers.onMeta?.(parsed);
      break;
    case "sources":
      handlers.onSources?.(parsed.sources);
      break;
    case "notice":
      handlers.onNotice?.(parsed.message);
      break;
    case "thinking":
      handlers.onThinking?.(parsed.text);
      break;
    case "delta":
      handlers.onDelta?.(parsed.text);
      break;
    case "usage":
      handlers.onUsage?.(parsed);
      break;
    case "title":
      handlers.onTitle?.(parsed.title);
      break;
    case "memory":
      handlers.onMemory?.(parsed);
      break;
    case "done":
      state.finished = true;
      handlers.onDone?.(parsed);
      break;
    case "error":
      state.finished = true;
      handlers.onError?.(buildStreamError(parsed));
      break;
  }
}

function buildStreamError(payload = {}) {
  const err = new Error(payload.message || "Beklenmeyen bir hata oluştu.");
  err.code = payload.code || "UNKNOWN_ERROR";
  err.status = payload.status ?? null;
  err.provider = payload.provider || null;
  err.providerType = payload.providerType || null;
  err.retryable = Boolean(payload.retryable);
  err.rawMessage = payload.rawMessage || payload.message || null;
  err.requestId = payload.requestId || null;
  err.debug = payload.debug || null;
  err.userMessage =
    payload.message || friendlyMessageForCode(err.code, err.status);
  return err;
}

function statusToCode(status) {
  if (status === 400) return "BAD_REQUEST";
  if (status === 401) return "INVALID_API_KEY";
  if (status === 402) return "QUOTA_EXCEEDED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "PROVIDER_UNAVAILABLE";
  return "UPSTREAM_ERROR";
}

function friendlyMessageForCode(code, status) {
  if (code === "BAD_REQUEST") {
    return "İstek geçersiz (Bad Request). Mesaj içeriğini veya model seçimini kontrol edin.";
  }
  if (code === "INVALID_API_KEY") {
    return "API anahtarı hatalı veya geçersiz. Ayarlar > API Keys bölümünden güncelleyin.";
  }
  if (code === "QUOTA_EXCEEDED") {
    return "Kota dolmuş görünüyor. Sağlayıcı hesabınızdaki quota/billing durumunu kontrol edin.";
  }
  if (code === "FORBIDDEN") {
    return "Bu işlem için yetkiniz yok. Anahtar izinlerini veya model erişimini kontrol edin.";
  }
  if (code === "RATE_LIMITED") {
    return "Çok sık istek gönderildi. Birkaç saniye bekleyip tekrar deneyin.";
  }
  if (code === "PROVIDER_UNAVAILABLE") {
    return "Sağlayıcı tarafında geçici bir sorun var. Lütfen biraz sonra tekrar deneyin.";
  }
  if (code === "OLLAMA_OFFLINE") {
    return "Ollama'ya bağlanılamadı. `ollama serve` ile başlatıp tekrar deneyin.";
  }
  if (code === "CONNECTION_CLOSED") {
    return "Bağlantı beklenmedik şekilde kapandı. Lütfen tekrar deneyin.";
  }
  if (status && status >= 500) {
    return "Sunucu tarafında geçici bir hata oluştu. Lütfen tekrar deneyin.";
  }
  return "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.";
}
