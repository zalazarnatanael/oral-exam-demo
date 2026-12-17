import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Separate from the tests: the evals call OpenAI, so they cost money and take about a minute. */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: { include: ["evals/**/*.eval.ts"], testTimeout: 180_000, maxConcurrency: 4, fileParallelism: false, reporters: ["default"] },
});
