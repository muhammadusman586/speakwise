import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { WEB_URL } from "./env.mjs";
import { createTestUser, signIn } from "./helpers.mjs";

test("an unknown call shows not found, not the outage message", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    for (const path of ["sessions", "practice"]) {
      await page.goto(`${WEB_URL}/${path}/${randomUUID()}`);
      await expect(page.getByText("This page could not be found.")).toBeVisible();
      await expect(page.getByText("We can’t load your calls right now.")).toHaveCount(0);
    }
  } finally {
    await user.remove();
  }
});
