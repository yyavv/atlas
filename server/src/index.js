import express from "express";
import cors from "cors";
import { PORT, HOST, DB_PATH } from "./config.js";
import { getDb, closeDb } from "./database/db.js";
import chatsRouter from "./routes/chats.js";
import messagesRouter from "./routes/messages.js";
import settingsRouter from "./routes/settings.js";
import streamRouter from "./routes/stream.js";

// Initialise the database (creates file + schema on first run).
getDb();

const app = express();
app.use(
  cors({
    origin: "*",
  }),
);
app.use(express.json({ limit: "10mb" }));

app.get("/api/health", (req, res) => res.json({ ok: true, db: DB_PATH }));

app.use("/api/chats", chatsRouter);
app.use("/api/messages", messagesRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/chat", streamRouter);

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
process.on("SIGTERM", shutdown);
