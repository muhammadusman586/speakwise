import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function load(file, names) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && names.includes(match[1]) && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}

load(path.join(root, "web/.env.local"), ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"]);
load(path.join(root, "api/.env"), ["CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"]);

export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
export const API_PORT = Number(process.env.E2E_API_PORT ?? 4100);
export const WEB_URL = `http://localhost:${WEB_PORT}`;
export const API_URL = `http://localhost:${API_PORT}`;
export const AGENT_KEY = "e2e-agent-key";
export const TEST_EMAIL = process.env.E2E_EMAIL ?? "speakwise.tester+clerk_test@example.com";
export const TEST_CODE = process.env.E2E_CODE ?? "424242";

const publishable = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? process.env.CLERK_PUBLISHABLE_KEY ?? "";
export const clerkSecret = process.env.CLERK_SECRET_KEY ?? "";
export const clerkPublishable = publishable;
export const hasClerk = Boolean(publishable && clerkSecret);
