import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // בדיקות האינטגרציה רצות מול Neon (DATABASE_URL), ולכן איטיות יותר מ-SQLite מקומי.
  test: { include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"], testTimeout: 60_000, hookTimeout: 60_000 },
});
