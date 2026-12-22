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

test("Overview and Practice use the latest call for focus, and scores compare within one call type", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    await page.waitForFunction(() => window.Clerk?.session);
    await finishCall(page, "viva", filler, 10);
    const latest = await finishCall(page, "daily-drill", fast, 3);

    const { body } = await asUser(page, "GET", `/api/sessions/${latest}`);
    const focus = focusSkill(body.session.report.scores).label.toLowerCase();

    const shown = (text) => page.getByText(text).locator("visible=true").first();
    await page.goto(`${WEB_URL}/dashboard`);
    await expect(shown(`Today, work on your ${focus}.`)).toBeVisible();
    await expect(shown(`Work on your ${focus}`)).toBeVisible();
    await expect(shown("First call of this type")).toBeVisible();
    await expect(page.getByText(/pts/)).toHaveCount(0);

    await expect(page.getByRole("link", { name: "Open code mentor" })).toBeVisible();
    await page.goto(`${WEB_URL}/dashboard/practice`);
    await expect(page.getByText("Working on").locator("..")).toContainText(focus);

    await page.waitForFunction(() => window.Clerk?.session);
    const technical = await asUser(page, "POST", "/api/sessions", { scenarioId: "tech-interview" });
    expect(technical.status).toBe(201);
    await page.goto(`${WEB_URL}/practice/${technical.body.session.id}`);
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
