import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Read .env files (no VITE_ prefix filter) so we can reuse the same PORT the
  // Express server binds to as the dev proxy target — they never drift.
  const env = loadEnv(mode, process.cwd(), "");

  const serverPort = env.PORT || "4000"; // Express API port (same default as server/src/config.js)
  const serverHost = env.HOST || "127.0.0.1";
  const devPort = Number(env.VITE_PORT) || 5173; // Vite dev server port

  // Tauri expects a fixed host; ignores the HMR websocket on the file:// host.
  const tauriHost = process.env.TAURI_DEV_HOST;

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(process.cwd(), "src"),
      },
    },
    // Prevent Vite from obscuring Rust errors during `tauri dev`.
    clearScreen: false,
    server: {
      port: devPort,
      strictPort: true,
      host: tauriHost || false,
      hmr: tauriHost
        ? { protocol: "ws", host: tauriHost, port: 1421 }
        : undefined,
      watch: {
        // Don't watch the Rust / server source from the web dev server.
        ignored: ["**/src-tauri/**", "**/server/**"],
      },
      proxy: {
        "/api": {
          target: `http://${serverHost}:${serverPort}`,
          changeOrigin: true,
        },
      },
    },
    // Relative-path build so Tauri can load assets from the bundle.
    base: "./",
    build: {
      outDir: "dist",
      target: "esnext",
      sourcemap: false,
    },
  };
});
