import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      // Next provides this module only inside its own build.
      "server-only": path("./testing/server-only.ts"),
      "@": path("."),
    },
  },
  test: { restoreMocks: true, unstubGlobals: true, unstubEnvs: true },
});
