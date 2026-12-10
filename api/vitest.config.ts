import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    env: {
      NODE_ENV: "test",
      AGENT_API_KEY: "test-agent-key",
      LIVEKIT_URL: "",
      DATABASE_URL: "",
      TEST_DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://localhost:5432/speakwise_test",
    },
    include: ["test/**/*.test.ts"],
    fileParallelism: false,
  },
});
