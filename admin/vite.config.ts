import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// As telas são geradas em dist/ e o Worker (wrangler dev / deploy) serve essa pasta.
// Em "npm run dev:telas", o Vite recarrega as telas na hora e repassa /api para o wrangler dev.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://localhost:8787", changeOrigin: false } },
  },
});
