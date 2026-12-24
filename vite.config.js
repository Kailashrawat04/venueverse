import { downloads } from "./scripts/source.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { localServer } from "./server/local.js";
export default defineConfig({
  plugins: [
    react(),
    { name: "source-download", configureServer: downloads },
    {
      name: "venueverse-api",
      configureServer: localServer,
      configurePreviewServer: localServer,
    },
  ],
  build: { outDir: "dist/client", chunkSizeWarningLimit: 1150 },
});
