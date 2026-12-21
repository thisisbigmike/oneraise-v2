import { defineConfig } from "vitest/config";
import unit from "./vitest.config";

/**
 * Database tests: run real releases and refunds against a throwaway Postgres
 * (`npm run test:db`, which CI runs against a service container). They write,
 * so ledger.db.test.ts refuses any database that isn't on this machine.
 */
export default defineConfig({
  resolve: unit.resolve,
  test: { environment: "node", include: ["src/**/*.db.test.ts"], testTimeout: 120_000, hookTimeout: 300_000, fileParallelism: false },
});
