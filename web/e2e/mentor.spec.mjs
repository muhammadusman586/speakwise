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
