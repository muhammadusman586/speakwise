import { expect, test } from "@playwright/test";
import { WEB_URL } from "./env.mjs";
import { asAgent, createTestUser, signIn } from "./helpers.mjs";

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

test("up next skips a problem solved without a call and moves on after the next solve", async ({ page }) => {
  const user = await createTestUser();
  try {
    const saved = await asAgent("POST", "/api/agent/mentor/attempts", {
      userId: user.id,
      problemId: "pair-sum",
      solved: false,
      linesDictated: 0,
      checkIns: 0,
      testRuns: 1,
      bestPassed: 2,
      totalTests: 5,
      timeSec: 300,
    });
    expect(saved.status).toBe(201);
    await signIn(page, user.email);
    await page.evaluate(
      ([key, value]) => localStorage.setItem(key, value),
      [
        `speakwise.mentor.v1:${user.id}`,
        JSON.stringify({
          code: {
            "balanced-brackets":
              'function isBalanced(s) {\n  let rest = s;\n  for (const _ of s) rest = rest.replace("()", "").replace("[]", "").replace("{}", "");\n  return rest === "";\n}\n',
          },
          solved: ["pair-sum"],
        }),
      ],
    );
    await page.goto(`${WEB_URL}/mentor`);
    const list = page.getByRole("navigation", { name: "Problems" });
    const upNext = list.getByRole("button", { name: /^Up next/ });
    await expect(list.getByRole("button", { name: /^Pair that adds up ?, Solved/ })).toBeVisible();
    await list.getByRole("button", { name: /^First unique character/ }).click();
    await expect(upNext).toContainText("Balanced brackets");
    await expect(upNext).toContainText("A new pattern: stack.");

    await upNext.click();
    await expect(upNext).toHaveCount(0);
    await page.getByRole("button", { name: "Run tests" }).click();
    await expect(list.getByRole("button", { name: /^Balanced brackets ?, Solved/ })).toBeVisible();
    await expect(upNext).toContainText("Best single trade");
  } finally {
    await user.remove();
  }
});

test("the saved problem opens after a full load, a reload and a visit from the dashboard", async ({ page, isMobile }) => {
  const user = await createTestUser();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  try {
    await signIn(page, user.email);
    const key = `speakwise.mentor.v1:${user.id}`;
    const saved = { problemId: "best-trade", code: { "best-trade": "function bestTrade(prices) {\n  return 7;\n}\n" }, solved: ["pair-sum"] };
    const save = (value) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(value)]);
    await save(saved);
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => new MediaStream();
      window.__savedProblems = [];
      window.__shownProblems = [];
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, value) {
        if (k.startsWith("speakwise.mentor.v1:")) window.__savedProblems.push(JSON.parse(value).problemId);
        return setItem.call(this, k, value);
      };
      new MutationObserver(() => {
        const shown = document.querySelector('nav[aria-label="Problems"] [aria-current] .truncate')?.firstChild?.textContent;
        if (shown && shown !== window.__shownProblems.at(-1)) window.__shownProblems.push(shown);
      }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    const open = page.getByRole("navigation", { name: "Problems" }).locator("[aria-current]");
    const expectOpen = async (id, title) => {
      await expect(open).toContainText(title);
      await expect.poll(() => page.evaluate(() => window.__savedProblems.length)).toBeGreaterThan(0);
      expect(await page.evaluate(() => [...new Set(window.__savedProblems)])).toEqual([id]);
      expect(await page.evaluate(() => window.__shownProblems)).toEqual([title]);
      expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)).toEqual({ ...saved, problemId: id });
    };

    await page.goto(`${WEB_URL}/mentor`);
    await expectOpen("best-trade", "Best single trade");
    await expect(page.locator(".cm-content")).toContainText("return 7;");
    await page.reload();
    await expectOpen("best-trade", "Best single trade");

    await page.goto(`${WEB_URL}/dashboard`);
    if (isMobile) await page.getByRole("main").getByRole("button", { name: "Toggle Sidebar" }).click();
    await page.getByRole("link", { name: "Code mentor", exact: true }).click();
    await expectOpen("best-trade", "Best single trade");

    await page.route("**/api/mentor/token", (route) => route.fulfill({ status: 500, contentType: "application/json", body: '{"error":{"code":"internal_error","message":"x"}}' }));
    const asked = page.waitForRequest((request) => request.url().endsWith("/api/mentor/token") && request.method() === "POST");
    await page.getByRole("button", { name: "Talk to Kai" }).click();
    expect((await asked).postDataJSON()).toEqual({ problemId: "best-trade" });

    await page.goto(`${WEB_URL}/dashboard`);
    await save({ ...saved, problemId: "gone" });
    await page.goto(`${WEB_URL}/mentor`);
    await expectOpen("pair-sum", "Pair that adds up");
    expect(pageErrors).toEqual([]);
  } finally {
    await user.remove();
  }
});
