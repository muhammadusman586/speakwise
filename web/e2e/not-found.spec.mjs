import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { WEB_URL } from "./env.mjs";
import { createTestUser, signIn } from "./helpers.mjs";

test("an unknown or malformed call link shows not found, not the outage message", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    for (const [path, id] of ["sessions", "practice"].flatMap((p) => [[p, randomUUID()], [p, "not-a-call"]])) {
      await page.goto(`${WEB_URL}/${path}/${id}`);
      await expect(page.getByText("This page could not be found.")).toBeVisible();
      await expect(page.getByText("We can’t load your calls right now.")).toHaveCount(0);
    }
  } finally {
    await user.remove();
  }
});
