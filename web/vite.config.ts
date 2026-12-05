import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The browser talks to /api on the same origin; Vite proxies it to the API
// container, so no CORS setup is needed.
const proxy = {
  "/api": { target: process.env.API_PROXY_TARGET ?? "http://localhost:8000", changeOrigin: true },
};
// Public tunnels (ngrok) used for demos and phone QR scanning.
const allowedHosts = true as const; // demo: allow any host (ngrok, LAN IP)

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    allowedHosts,
    watch: { usePolling: process.env.CHOKIDAR_USEPOLLING === "true" },
    proxy,
  },
  // `vite preview` serves the optimised build (3 files instead of ~200 dev
  // modules). Use this behind ngrok: see the web-public service.
  preview: { host: "0.0.0.0", port: 4173, allowedHosts, proxy },
});
