import { expect, test } from "@playwright/test";
import { WEB_URL } from "./env.mjs";
import { asAgent, asUser, createTestUser, signIn } from "./helpers.mjs";

test("a silent call is shown as nothing said once the agent completes it, and is not counted as completed", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    await page.waitForFunction(() => window.Clerk?.session);
    const created = await asUser(page, "POST", "/api/sessions", { scenarioId: "viva" });
    const id = created.body.session.id;
    expect((await asAgent("POST", `/api/agent/sessions/${id}/start`)).status).toBe(200);

    expect((await asUser(page, "POST", `/api/sessions/${id}/end`)).status).toBe(200);
    await page.goto(`${WEB_URL}/sessions/${id}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Analysing your speech")).toBeVisible();
    const agentCompleted = Date.now();
    expect((await asAgent("POST", `/api/sessions/${id}/complete`)).status).toBe(200);
    await expect(page.getByText("Nothing was said. There’s no speech to score.")).toBeVisible({ timeout: 10_000 });
    console.log(`simulated agent completion to nothing-said: ${(Date.now() - agentCompleted) / 1000}s`);

    await page.goto(`${WEB_URL}/dashboard/history`);
    const row = page.locator("tr", { has: page.locator(`a[href="/sessions/${id}"]`) });
    await expect(row.getByText("Ended")).toBeVisible();
    await expect(row.getByText("Completed")).toHaveCount(0);
    await page.goto(`${WEB_URL}/dashboard/history?show=completed`);
    await expect(page.locator(`a[href="/sessions/${id}"]`)).toHaveCount(0);
    await page.goto(`${WEB_URL}/dashboard/history?show=unfinished`);
    await expect(page.locator(`a[href="/sessions/${id}"]`)).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  } finally {
    await user.remove();
  }
});
