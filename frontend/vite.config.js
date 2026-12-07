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
    proxy: {
      "/api": { target: apiTarget, changeOrigin: false },
      "/media": { target: apiTarget, changeOrigin: false },
    },
  },
});
