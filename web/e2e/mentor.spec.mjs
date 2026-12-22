import { expect, test } from "@playwright/test";
import { WEB_URL } from "./env.mjs";
import { createTestUser, signIn } from "./helpers.mjs";

test("the code mentor lists problems when the API is up", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    await page.goto(`${WEB_URL}/mentor`);
    await expect(page.getByText("Pair that adds up").first()).toBeVisible();
    await expect(page.getByText("We can’t load the code mentor right now.")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  } finally {
    await user.remove();
  }
});
