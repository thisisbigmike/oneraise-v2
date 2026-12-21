import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Unit tests: pure functions, no database. `npm test`. */
export default defineConfig({
  resolve: { alias: { "@": path("./src"), "server-only": path("./src/test/server-only.ts") } },
  test: { environment: "node", include: ["src/**/*.test.ts"], exclude: ["src/**/*.db.test.ts"] },
});
