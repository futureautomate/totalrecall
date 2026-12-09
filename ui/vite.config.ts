import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: here,
  plugins: [react()],
  // The graph chunk (cytoscape + fcose, ~565 kB) is lazy-loaded on /graph only, so the default warning doesn't apply.
  build: { outDir: path.resolve(here, "..", "dist", "ui-static"), emptyOutDir: true, chunkSizeWarningLimit: 700 },
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:4747" } },
});
