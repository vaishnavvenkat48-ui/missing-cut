/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  cacheDir: `node_modules/.vite-${process.env.MC_WEB_PORT ?? 5173}`,
  server: {
    host: "127.0.0.1",
    port: Number(process.env.MC_WEB_PORT ?? 5173),
    strictPort: true,
    // Host stays ours, so the engine can see that page and request match. Vite rewrites it by default.
    proxy: { "/api": { target: process.env.MC_API ?? "http://127.0.0.1:8000", changeOrigin: false } },
  },
  test: { environment: "jsdom", globals: true, setupFiles: "src/test-setup.ts", include: ["src/**/*.test.{ts,tsx}"] },
});
