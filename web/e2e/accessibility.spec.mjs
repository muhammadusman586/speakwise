import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { callFixture } from "./call-fixture.mjs";
import { API_URL, WEB_URL } from "./env.mjs";
import { asAgent, asUser, clerkToken, createTestUser, scenarioFor, signIn } from "./helpers.mjs";

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

const focusRing = () => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const box = el.closest(".cm-editor") ?? el;
  const canvas = document.createElement("canvas").getContext("2d");
  const rgba = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    return [...canvas.getImageData(0, 0, 1, 1).data];
  };
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const style = getComputedStyle(box);
  const page = luminance(rgba(getComputedStyle(document.body).backgroundColor).slice(0, 3));
  const color = rgba(style.outlineColor);
  const ring = luminance(color.slice(0, 3));
  const contrast = (Math.max(ring, page) + 0.05) / (Math.min(ring, page) + 0.05);
  const seen = window.__seen ?? (window.__seen = new Set());
  const repeat = seen.has(el);
  seen.add(el);
  return {
    repeat,
    name: `${el.tagName.toLowerCase()} ${el.ariaLabel || el.textContent.trim().slice(0, 40)}`,
    clear: style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2 && color[3] === 255 && contrast >= 3,
  };
};

const problemsOn = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
  const found = violations.flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.target.join(" ")}`));
  const headings = await page.locator("h1").count();
  if (headings !== 1) found.push(`${headings} h1`);
  await page.evaluate(() => {
    window.__seen = new Set();
    document.activeElement?.blur();
  });
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    await page.waitForFunction(() => !document.activeElement?.closest(".cm-editor:not(.cm-focused)"));
    const stop = await page.evaluate(focusRing);
    if (!stop || stop.repeat) break;
    if (!stop.clear) found.push(`focus ring: ${stop.name}`);
  }
  return found;
};

const finishCall = async (page) => {
  await page.waitForFunction(() => window.Clerk?.session);
  const { id } = (await asUser(page, "POST", "/api/sessions", { scenarioId: "viva" })).body.session;
  await asAgent("POST", `/api/agent/sessions/${id}/start`);
  await asAgent("POST", `/api/sessions/${id}/transcript`, {
    segments: [
      { speaker: "agent", text: "Tell me about your project.", start: 0, end: 3 },
      { speaker: "user", text: "Um, I basically build, um, web applications for small companies and I like it.", start: 4, end: 14 },
    ],
  });
  await asUser(page, "POST", `/api/sessions/${id}/end`);
  expect((await asAgent("POST", `/api/sessions/${id}/complete`)).status).toBe(200);
  return id;
};

let user;

test.beforeEach(async ({ page }) => {
  user = await createTestUser();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, user.email);
  await page.waitForFunction(() => window.Clerk?.session);
});

test.afterEach(async () => {
  await user?.remove();
});

test("every main page passes axe, has one h1 and a title, and shows where focus is", async ({ page, context }) => {
  test.setTimeout(180_000);
  const found = {};
  const titles = new Set();
  const themes = async (name, open) => {
    for (const theme of ["light", "dark"]) {
      await open(theme);
      await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important}" });
      await page.evaluate(() =>
        document.querySelectorAll("details").forEach((el) => {
          el.open = true;
        }),
      );
      const list = await problemsOn(page);
      if (list.length) found[`${theme} ${name}`] = list;
    }
  };
  const visit = (name, path) =>
    themes(name, async (theme) => {
      await page.evaluate((value) => localStorage.setItem("theme", value), theme);
      await page.goto(`${WEB_URL}${path}`);
      await expect(page.locator("main")).toBeVisible();
      await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toBeVisible();
      titles.add(await page.title());
      const moving = await page.evaluate(() =>
        document
          .getAnimations()
          .filter((a) => a.effect.getTiming().iterations === Infinity)
          .map((a) => a.animationName)
          .filter((name) => name !== "spin"),
      );
      expect(moving).toEqual([]);
    });

  await visit("goal", "/dashboard");
  const report = await finishCall(page);
  const lobby = (await asUser(page, "POST", "/api/sessions", { scenarioId: "job-interview" })).body.session.id;
  const pages = {
    landing: "/",
    overview: "/dashboard",
    practice: "/dashboard/practice",
    history: "/dashboard/history",
    notebook: "/dashboard/notebook",
    settings: "/dashboard/settings",
    lobby: `/practice/${lobby}`,
    report: `/sessions/${report}`,
    mentor: "/mentor",
    privacy: "/privacy",
    missing: "/no-such-page",
  };
  for (const [name, path] of Object.entries(pages)) await visit(name, path);

  const url = `${WEB_URL}${pages.lobby}`;
  await page.goto(url);
  const styles = await page.evaluate(() => [...document.querySelectorAll("link[rel=stylesheet]")].map((el) => el.outerHTML).join(""));
  const auth = await context.newPage();
  await auth.goto(`${WEB_URL}/privacy`);
  await auth.waitForFunction(() => window.Clerk?.session);
  await page.exposeFunction("__e2eToken", () => clerkToken(auth));
  await page.addInitScript(() => {
    window.__simulateRoom = true;
  });
  const script = await callFixture({ apiUrl: API_URL, sessionId: lobby, scenario: await scenarioFor("job-interview"), authenticated: true });
  let theme;
  await page.route(url, (route) =>
    route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en" class="${theme}"><head><title>Practice call</title>${styles}</head><body><div id="app"></div></body></html>` }),
  );
  await themes("call", async (value) => {
    theme = value;
    await page.goto(url);
    await page.addScriptTag({ content: script });
    await page.getByRole("button", { name: "Start the call" }).click();
    await expect(page.getByRole("button", { name: "End call" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Job interview" })).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: /^(Connecting|Live)$/ })).toHaveCount(1);
  });
  expect(found).toEqual({});
  expect(titles.size).toBe(Object.keys(pages).length);
});

test("the main path works with the keyboard alone", async ({ page, isMobile }) => {
  const press = (key) => page.keyboard.press(key);
  const tabTo = async (target) => {
    for (let i = 0; i < 40; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await press("Tab");
    }
    await expect(target).toBeFocused();
  };
  const closesWithEscape = async (trigger, dialog) => {
    await tabTo(trigger);
    await press("Enter");
    await expect(dialog).toBeVisible();
    const holdsFocus = () => dialog.evaluate((el) => el.contains(document.activeElement));
    await expect.poll(holdsFocus).toBe(true);
    for (let i = 0; i < 12; i++) {
      await press("Tab");
      await expect.poll(holdsFocus).toBe(true);
    }
    await press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  };

  await finishCall(page);
  await page.goto(`${WEB_URL}/dashboard/history`);
  await expect(page.locator("main")).toBeVisible();
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).not.toBeInViewport();
  await press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await press("Enter");
  await expect(page.locator("main")).toBeFocused();

  if (isMobile) await closesWithEscape(page.locator("[data-sidebar=trigger]"), page.getByRole("dialog"));
  await closesWithEscape(page.getByRole("button", { name: "Delete call" }).first(), page.getByRole("alertdialog"));

  if (!isMobile) {
    await tabTo(page.getByRole("radio", { name: "Dark" }));
    await press("ArrowLeft");
    await expect(page.getByRole("radio", { name: "Light" })).toBeFocused();
    await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
  }

  await page.goto(`${WEB_URL}/mentor`);
  const editor = page.getByRole("textbox", { name: /Code editor/ });
  await tabTo(editor);
  await press("Escape");
  await press("Tab");
  await expect(page.getByRole("button", { name: "Reset" })).toBeFocused();
  await tabTo(page.getByRole("button", { name: "Run tests" }));
  await press("Enter");
  await expect(page.getByRole("status").filter({ hasText: /tests passed|did not run/ })).toBeVisible();

  await page.goto(`${WEB_URL}/dashboard/practice`);
  await expect(page.locator("main")).toBeVisible();
  await press("Tab");
  await press("Enter");
  const start = page.locator("main").getByRole("button", { name: "Start", exact: true }).first();
  await tabTo(start);
  await press("Enter");
  await page.waitForURL(/\/practice\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await tabTo(page.getByRole("button", { name: "Start the call" }));
});
