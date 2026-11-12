import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  base: "/",
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: { "/api": "http://127.0.0.1:8000" },
    allowedHosts: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: [
        resolve(__dirname, "landing/index.html"),
        resolve(__dirname, "app/index.html"),
        resolve(__dirname, "find/index.html"),
        resolve(__dirname, "lab/index.html"),
        resolve(__dirname, "store/index.html"),
      ],
    },
  },
});
