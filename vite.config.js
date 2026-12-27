import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2020",
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/[\\/]+/g, "/");
          if (
            normalized.includes("/node_modules/three/") ||
            normalized === "three" ||
            normalized.startsWith("three/")
          ) {
            return "three";
          }
        },
      },
    },
  },
});
