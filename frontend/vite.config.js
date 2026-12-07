import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The SPA calls /api and /media on its own origin; Vite proxies them to Django.
// This keeps the session and CSRF cookies same-origin, so no CORS setup is needed.
const apiTarget = process.env.VITE_API_PROXY_TARGET || "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    // File events from a Windows host do not reach a Docker container, so poll instead.
    watch: process.env.VITE_USE_POLLING === "true" ? { usePolling: true, interval: 300 } : undefined,
    proxy: {
      "/api": { target: apiTarget, changeOrigin: false },
      "/media": { target: apiTarget, changeOrigin: false },
    },
  },
});
