import { expect } from "@playwright/test";
import { AGENT_KEY, API_URL, TEST_CODE, TEST_EMAIL, WEB_URL } from "./env.mjs";

export async function signIn(page) {
  await page.goto(`${WEB_URL}/sign-in`);
  await page.getByLabel("Email address").fill(TEST_EMAIL);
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

export const asAgent = (method, path, body) =>
  call(path, { method, headers: { "x-agent-key": AGENT_KEY, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

export const asUser = (page, method, path) =>
  clerkToken(page).then((token) => call(path, { method, headers: { authorization: `Bearer ${token}` } }));

export const scenarioFor = async (id) => {
  const { body } = await call("/api/scenarios");
  return body.scenarios.find((s) => s.id === id);
};
