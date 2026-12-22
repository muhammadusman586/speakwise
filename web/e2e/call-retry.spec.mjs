import { expect, test } from "@playwright/test";
import { callFixture } from "./call-fixture.mjs";

for (const width of [1280, 390]) {
  test(`failed join stays in practice and retries with a fresh token at ${width}px`, async ({ page }) => {
    const url = "http://localhost:3217/practice/example";
    await page.setViewportSize({ width, height: 844 });
    await page.route(url, route => route.fulfill({ contentType: "text/html", body: '<div id="app"></div>' }));
    let attempts = 0;
    await page.route("**/api/sessions/example/token", route => route.fulfill({
      json: { serverUrl: "wss://127.0.0.1:1", token: ++attempts === 1 ? "unreachable" : "retry", transcript: [] },
    }));
    await page.goto(url);
    await page.addScriptTag({ content: await callFixture() });
    await page.getByRole("button", { name: "Start the call" }).click();
    await expect(page.getByRole("alert")).toContainText("Could not connect");
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("button", { name: "Resume call" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "End call" })).toHaveCount(0);
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-joined", "true");
    await expect(page.getByRole("button", { name: "End call" })).toBeVisible();
    await expect(page).toHaveURL(url);
    expect(attempts).toBe(2);
  });
}
