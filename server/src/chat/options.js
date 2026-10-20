// Request sanitising shared by the chat routes.

// Sampling options forwarded to the model. Anything else is dropped.
export const NUMERIC_OPTIONS = [
  "temperature",
  "top_p",
  "top_k",
  "min_p",
  "num_ctx",
  "num_predict",
  "repeat_penalty",
  "repeat_last_n",
  "presence_penalty",
  "frequency_penalty",
  "seed",
];

export function sanitizeOptions(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const key of NUMERIC_OPTIONS) {
    const v = raw[key];
    if (v === "" || v === null || v === undefined) continue;
    const n = Number(v);
    if (Number.isFinite(n)) out[key] = n;
  }
  if (Array.isArray(raw.stop)) {
    const stop = raw.stop.map(String).filter(Boolean);
    if (stop.length) out.stop = stop;
  }
  return out;
}
