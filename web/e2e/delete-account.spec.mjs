import { expect, test } from "@playwright/test";
import { WEB_URL, clerkSecret } from "./env.mjs";
import { asUser, createTestUser, signIn } from "./helpers.mjs";

let user;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async () => {
  await user?.remove().catch(() => {});
});

test("a learner deletes their account and data from settings", async ({ page, context }) => {
  const timeZoneCookies = async () => (await context.cookies(WEB_URL)).filter((c) => c.name === "time-zone");
  await signIn(page, user.email);
  await page.waitForFunction(() => window.Clerk?.session);
  expect((await asUser(page, "PATCH", "/api/me/profile", { goal: "viva" })).status).toBe(200);
  expect((await asUser(page, "POST", "/api/sessions", { scenarioId: "viva" })).status).toBe(201);

  await page.goto(`${WEB_URL}/dashboard/settings`);
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("can’t be undone");
  await page.screenshot({ path: test.info().outputPath("dialog.png") });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await page.screenshot({ path: test.info().outputPath("settings.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

  await page.route("**/api/me", (route) => route.fulfill({ status: 500, contentType: "application/json", body: '{"error":{"code":"internal_error","message":"x"}}' }), { times: 1 });
  await page.getByRole("button", { name: "Delete account" }).click();
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Try again");
  expect(await timeZoneCookies()).toHaveLength(1);
  await dialog.getByRole("button", { name: "Delete account" }).click();

  await page.waitForURL(`${WEB_URL}/`);
  await expect(page.locator('main a[href="/sign-up"]').first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(await timeZoneCookies()).toEqual([]);
  const gone = await fetch(`https://api.clerk.com/v1/users/${user.id}`, { headers: { authorization: `Bearer ${clerkSecret}` } });
  expect(gone.status).toBe(404);
  await page.goto(`${WEB_URL}/dashboard`);
  await page.waitForURL(/\/sign-in/);
});

test("the account menu has no second way to delete the account", async ({ page, isMobile }) => {
  test.skip(isMobile, "Same markup as desktop");
  await signIn(page, user.email);
  await page.waitForFunction(() => window.Clerk?.loaded);
  await page.evaluate(() => window.Clerk.openUserProfile());
  await page.getByRole("button", { name: "Security" }).click();
  await expect(page.getByText("Active devices")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("security.png") });
  await expect(page.getByRole("button", { name: "Delete account" }).locator("visible=true")).toHaveCount(0);
});
