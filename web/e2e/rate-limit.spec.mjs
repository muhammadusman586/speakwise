import { expect, test } from "@playwright/test";
import { WEB_URL } from "./env.mjs";
import { asUser, createTestUser, signIn } from "./helpers.mjs";

test("the 31st new session in an hour is rejected with a retry time", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    await page.waitForFunction(() => window.Clerk?.session);
    const ids = [];
    for (let i = 0; i < 30; i++) {
      const created = await asUser(page, "POST", "/api/sessions", { scenarioId: "viva" });
      expect(created.status).toBe(201);
      ids.push(created.body.session.id);
    }
    const blocked = await asUser(page, "POST", "/api/sessions", { scenarioId: "viva" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("rate_limited");
    expect(blocked.body.error.message).toMatch(/^Too many requests\. Try again in /);

    await page.goto(`${WEB_URL}/dashboard`);
    await expect(page.getByRole("heading", { name: "What do you want to practise?" })).toBeVisible();
    await page.waitForFunction(() => window.Clerk?.session);
    for (const id of ids) expect((await asUser(page, "DELETE", `/api/sessions/${id}`)).status).toBe(204);
  } finally {
    await user.remove();
  }
});
