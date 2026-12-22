import { expect, test } from "@playwright/test";
import { WEB_URL } from "./env.mjs";
import { focusSkill } from "../src/lib/stats.ts";
import { asAgent, asUser, createTestUser, signIn } from "./helpers.mjs";

const fast = Array.from({ length: 40 }, (_, i) => `word${i}`).join(" ");
const filler = "Um, I basically, um, like, you know, kind of build, um, web applications, actually, for small companies.";

async function finishCall(page, scenarioId, text, seconds) {
  const created = await asUser(page, "POST", "/api/sessions", { scenarioId });
  expect(created.status).toBe(201);
  const id = created.body.session.id;
  expect((await asAgent("POST", `/api/agent/sessions/${id}/start`)).status).toBe(200);
  expect((await asAgent("POST", `/api/sessions/${id}/transcript`, {
    segments: [
      { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 3 },
      { speaker: "user", text, start: 4, end: 4 + seconds },
    ],
  })).status).toBe(202);
  expect((await asUser(page, "POST", `/api/sessions/${id}/end`)).status).toBeLessThan(300);
  expect((await asAgent("POST", `/api/sessions/${id}/complete`)).status).toBe(200);
  return id;
}

test("both Practice links show the latest focus and History compares within one call type", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    await page.waitForFunction(() => window.Clerk?.session);
    const firstViva = await finishCall(page, "viva", filler, 10);
    const secondViva = await finishCall(page, "viva", fast, 18);
    const latest = await finishCall(page, "daily-drill", fast, 3);

    const { body } = await asUser(page, "GET", `/api/sessions/${latest}`);
    const focus = focusSkill(body.session.report.scores).label.toLowerCase();

    const score = async (id) => (await asUser(page, "GET", `/api/sessions/${id}`)).body.session.report.scores.overall;
    const change = await score(secondViva) - await score(firstViva);
    expect(change).not.toBe(0);

    for (const path of ["/dashboard", "/dashboard/practice"]) {
      await page.goto(WEB_URL + path);
      await expect(page.getByRole("heading", { name: "Practice", exact: true })).toBeVisible();
      await expect(page.getByText(`Focus on ${focus}`)).toBeInViewport();
      await expect(page.getByText(/Focus on /)).toHaveCount(1);
      await expect(page.getByRole("button", { name: "Start", exact: true })).toBeInViewport();
      await expect(page.getByRole("button", { name: /Daily drill/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /Level check/ })).toBeVisible();
      await expect(page.locator('a[href="/mentor"]')).toHaveCount(0);
      await expect(page.getByText(/pts/)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    }

    await page.getByRole("link", { name: "History" }).click();
    const type = page.getByRole("combobox", { name: "Call type" });
    await expect(type).toHaveValue("daily-drill");
    await expect(page.getByText("First call of this type")).toBeVisible();
    await expect(page.getByText(/pts/)).toHaveCount(0);
    await type.selectOption("viva");
    await expect(page.getByText(`${change} pts since your previous call of this type`)).toBeVisible();
    await expect(page.locator('[aria-label^="Overall score over your last 2 calls"]')).toBeVisible();
    await type.selectOption("daily-drill");
    await expect(page.getByText("First call of this type")).toBeVisible();
    await expect(page.getByText(/pts/)).toHaveCount(0);

    await page.getByRole("link", { name: "Practice" }).click();
    await page.getByRole("button", { name: /Technical interview/ }).click();
    await expect(page.getByRole("heading", { name: "Technical interview" })).toBeVisible();
    const link = page.getByText("Practise with Kai first");
    await expect(link).toHaveAttribute("href", "/mentor");
    if (page.viewportSize().width >= 1024) {
      await expect(link).toBeVisible();
      await link.click();
      await expect(page.getByText("Kai, your coding mentor")).toBeVisible();
    } else {
      await expect(link).toBeHidden();
    }
  } finally {
    await user.remove();
  }
});
