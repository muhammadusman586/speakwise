import { expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { AGENT_KEY, API_URL, TEST_CODE, WEB_URL, clerkSecret } from "./env.mjs";

async function clerk(method, path, body) {
  const res = await fetch(`https://api.clerk.com/v1${path}`, {
    method,
    headers: { authorization: `Bearer ${clerkSecret}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Clerk ${method} ${path} failed with ${res.status}`);
  return res.json();
}

export async function createTestUser() {
  const email = `speakwise.e2e.${randomUUID().slice(0, 8)}+clerk_test@example.com`;
  const user = await clerk("POST", "/users", { email_address: [email], skip_password_requirement: true });
  return { id: user.id, email, remove: () => clerk("DELETE", `/users/${user.id}`) };
}

export async function signIn(page, email) {
  await page.goto(`${WEB_URL}/sign-in`);
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  await page.keyboard.type(TEST_CODE, { delay: 50 });
  await page.waitForURL(/\/dashboard/);
}

export const clerkToken = (page) => page.evaluate(() => window.Clerk.session.getToken());

async function call(path, init) {
  const res = await fetch(`${API_URL}${path}`, init);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

export const asAgent = (method, path, body, headers) =>
  call(path, { method, headers: { "x-agent-key": AGENT_KEY, "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });

export const asUser = (page, method, path, body, headers) =>
  clerkToken(page).then((token) =>
    call(path, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );

export const scenarioFor = async (id) => {
  const { body } = await call("/api/scenarios");
  return body.scenarios.find((s) => s.id === id);
};

export async function silentRecording(page, seconds) {
  const bytes = await page.evaluate(async (seconds) => {
    const context = new AudioContext();
    const destination = context.createMediaStreamDestination();
    const silence = context.createConstantSource();
    silence.offset.value = 0;
    silence.connect(destination);
    silence.start();
    const recorder = new MediaRecorder(destination.stream, { mimeType: "audio/webm" });
    const data = new Promise((resolve) => { recorder.ondataavailable = (event) => resolve(event.data); });
    recorder.start();
    silence.onended = () => recorder.stop();
    silence.stop(context.currentTime + seconds);
    const blob = await data;
    await context.close();
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, seconds);
  return Buffer.from(bytes);
}
