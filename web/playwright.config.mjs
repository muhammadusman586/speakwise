import { defineConfig } from "@playwright/test";
import { API_PORT, API_URL, WEB_PORT, WEB_URL, AGENT_KEY, clerkPublishable, clerkSecret, hasClerk } from "./e2e/env.mjs";

const apiEnv = {
  PORT: String(API_PORT),
  NODE_ENV: "development",
  CORS_ORIGINS: WEB_URL,
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "",
  RECORDINGS_DIR: "/tmp/speakwise-e2e-recordings",
  LIVEKIT_URL: "wss://e2e.invalid",
  LIVEKIT_API_KEY: "e2e-key",
  LIVEKIT_API_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123",
  AGENT_API_KEY: AGENT_KEY,
  CLERK_PUBLISHABLE_KEY: clerkPublishable,
  CLERK_SECRET_KEY: clerkSecret,
};

const webEnv = {
  TZ: "UTC",
  NEXT_PUBLIC_API_URL: API_URL,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: clerkPublishable,
  CLERK_SECRET_KEY: clerkSecret,
};

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.results",
  timeout: 90_000,
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: { trace: "retain-on-failure", permissions: ["microphone"], launchOptions: { args: ["--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets,PrivateNetworkAccessSendPreflights"] } },
  projects: [
    { name: "call-retry", testMatch: "call-retry.spec.mjs" },
    { name: "answer-again", testMatch: "answer-again.spec.mjs" },
    ...(hasClerk
      ? [
          { name: "comparison", testMatch: "comparison.spec.mjs" },
          { name: "time-zone", testMatch: "time-zone.spec.mjs", use: { viewport: { width: 1280, height: 800 } } },
          { name: "replay-check", testMatch: "replay-check.spec.mjs" },
          { name: "main-path-desktop", testMatch: "main-path.spec.mjs", use: { viewport: { width: 1280, height: 800 } } },
          { name: "recording-retry", testMatch: "recording-retry.spec.mjs" },
          { name: "rate-limit", testMatch: "rate-limit.spec.mjs" },
          { name: "readable-phone", testMatch: "readable.spec.mjs", use: { viewport: { width: 390, height: 844 }, isMobile: true } },
          { name: "mentor-desktop", testMatch: "mentor.spec.mjs", use: { viewport: { width: 1280, height: 800 } } },
          { name: "mentor-phone", testMatch: "mentor.spec.mjs", use: { viewport: { width: 390, height: 844 }, isMobile: true } },
          { name: "silent-desktop", testMatch: "silent-call.spec.mjs", use: { viewport: { width: 1280, height: 800 } } },
          { name: "silent-phone", testMatch: "silent-call.spec.mjs", use: { viewport: { width: 390, height: 844 }, isMobile: true } },
          { name: "delete-account-desktop", testMatch: "delete-account.spec.mjs", use: { viewport: { width: 1280, height: 800 } } },
          { name: "delete-account-phone", testMatch: "delete-account.spec.mjs", use: { viewport: { width: 390, height: 844 }, isMobile: true } },
          { name: "not-found", testMatch: "not-found.spec.mjs", use: { viewport: { width: 390, height: 844 }, isMobile: true } },
          { name: "focus-desktop", testMatch: "focus.spec.mjs", use: { viewport: { width: 1280, height: 800 } } },
          { name: "focus-phone", testMatch: "focus.spec.mjs", use: { viewport: { width: 390, height: 844 }, isMobile: true } },
          { name: "accessibility-desktop", testMatch: "accessibility.spec.mjs", use: { viewport: { width: 1280, height: 800 } } },
          { name: "accessibility-phone", testMatch: "accessibility.spec.mjs", use: { viewport: { width: 390, height: 844 }, isMobile: true } },
          { name: "main-path-phone", testMatch: "main-path.spec.mjs", use: { viewport: { width: 390, height: 844 }, isMobile: true } },
        ]
      : []),
  ],
  webServer: hasClerk
    ? [
        { command: "pnpm exec tsx --import ../web/e2e/coach-gateway.mjs --import ../web/e2e/past-calls.mjs src/server.ts", cwd: "../api", url: `${API_URL}/api/scenarios`, env: apiEnv, reuseExistingServer: !process.env.CI, timeout: 60_000 },
        { command: `pnpm exec next build && pnpm exec next start -p ${WEB_PORT}`, url: WEB_URL, env: webEnv, reuseExistingServer: !process.env.CI, timeout: 300_000 },
      ]
    : undefined,
});
