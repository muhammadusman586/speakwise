import { defineConfig } from "vitest/config";

// Behaviour tests talk to real models through LiveKit Inference, so they are slow,
// cost a little, and live apart from the fast unit tests. Run with `pnpm eval`.
export default defineConfig({
  test: { include: ["test/**/*.eval.ts"], testTimeout: 90_000, setupFiles: ["dotenv/config"], env: { DOTENV_CONFIG_PATH: ".env.local" } },
});
