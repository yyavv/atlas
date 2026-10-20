import express from "express";
import cors from "cors";
import { PORT, HOST, DB_PATH } from "./config.js";
import { getDb, closeDb, isEncrypted } from "./database/db.js";
import { originGuard, authGuard, isAllowedOrigin } from "./security.js";
import authRouter from "./routes/auth.js";
import chatsRouter from "./routes/chats.js";
import messagesRouter from "./routes/messages.js";
import settingsRouter from "./routes/settings.js";
import streamRouter from "./routes/stream.js";
import ollamaRouter from "./routes/ollama.js";
import filesRouter from "./routes/files.js";
import collectionsRouter from "./routes/collections.js";
import memoriesRouter from "./routes/memories.js";

// Initialise the database (creates file + schema on first run). An encrypted
// database stays closed until the user unlocks it from the app.
if (!isEncrypted()) getDb();

const app = express();
app.use(originGuard);
app.use(
  cors({
    origin: (origin, cb) => cb(null, isAllowedOrigin(origin)),
  }),
);
app.use(express.json({ limit: "80mb" }));

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);

// Everything below requires an unlocked database when a password is set.
app.use("/api", authGuard);

app.use("/api/chats", chatsRouter);
app.use("/api/messages", messagesRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/chat", streamRouter);
app.use("/api/ollama", ollamaRouter);
app.use("/api/files", filesRouter);
app.use("/api/collections", collectionsRouter);
app.use("/api/memories", memoriesRouter);

// Fallback error handler.
app.use((err, req, res, next) => {
  console.error(err);
  res
    .status(err.status || 500)
    .json({ error: err.message || "Internal error" });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Atlas server listening on http://${HOST}:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `\n✖ Port ${PORT} is already in use.\n` +
        `  Another Atlas server is probably already running.\n` +
        `  • If you used "npm run start" or "npm run tauri:dev", the server is\n` +
        `    already started — you don't need "npm run server:dev" as well.\n` +
        `  • Otherwise free the port or set a different PORT in your .env file.\n` +
        `  Windows: Get-NetTCPConnection -LocalPort ${PORT} -State Listen | ` +
        `Select OwningProcess  →  Stop-Process -Id <PID> -Force\n`,
    );
    process.exit(1);
  }
  throw err;
});

function shutdown() {
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);

// Started by the desktop app: quit if the app goes away without stopping us
// (crash, force quit), so no orphan keeps the port and database open.
const parentPid = Number(process.env.ATLAS_PARENT_PID);
if (parentPid) {
  setInterval(() => {
    try {
      process.kill(parentPid, 0);
    } catch {
      shutdown();
    }
  }, 2000).unref();
}
// A request still running when the database gets locked can fail late; log it
// instead of letting it take the whole server down.
process.on("unhandledRejection", (err) => console.error("Unhandled rejection:", err));
process.on("SIGTERM", shutdown);
