import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The browser talks to /api on the same origin; Vite proxies it to the API
// container, so no CORS setup is needed in development.
export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    // Allow public tunnels (ngrok) for demos and phone QR scanning.
    allowedHosts: [".ngrok-free.app", ".ngrok-free.dev", ".ngrok.app", ".ngrok.io"],
    watch: { usePolling: process.env.CHOKIDAR_USEPOLLING === "true" },
    proxy: {
      "/api": { target: process.env.API_PROXY_TARGET ?? "http://localhost:8000", changeOrigin: true },
    },
  },
});
