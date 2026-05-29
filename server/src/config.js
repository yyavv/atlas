import "./loadEnv.js"; // populate process.env from .env files (must run first)
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PORT = Number(process.env.PORT) || 4000;
export const HOST = process.env.HOST || "127.0.0.1";

// Local-first: keep all data under a per-user app data directory so the
// database survives app reinstalls and lives outside the source tree.
function resolveDataDir() {
  if (process.env.ATLAS_DATA_DIR) return process.env.ATLAS_DATA_DIR;

  const platform = process.platform;
  const home = os.homedir();
  if (platform === "win32") {
    return path.join(
      process.env.APPDATA || path.join(home, "AppData", "Roaming"),
      "atlas-chat",
    );
  }
  if (platform === "darwin") {
    return path.join(home, "Library", "Application Support", "atlas-chat");
  }
  return path.join(
    process.env.XDG_DATA_HOME || path.join(home, ".local", "share"),
    "atlas-chat",
  );
}

export const DATA_DIR = resolveDataDir();
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, "atlas.sqlite");
export const SCHEMA_PATH = path.join(__dirname, "database", "schema.sql");
