import { expect, test } from "@playwright/test";
import { WEB_URL } from "./env.mjs";
import { asAgent, asUser, createTestUser, signIn } from "./helpers.mjs";

const problems = () => {
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (color) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top, under) => top.slice(0, 3).map((c, i) => c * top[3] + under[i] * (1 - top[3]));
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 2;
  const found = new Set();
  for (const el of document.querySelectorAll("button, select, summary, [role=tab], a[class*=button], nav[aria-label=Main] a, [data-slot=card] a")) {
    const { width, height } = el.getBoundingClientRect();
    if (visible(el) && !el.closest(".cl-userButtonTrigger, [data-clerk-component], p") && (height < 43.5 || width < 43.5)) {
      found.add(`tap ${Math.round(width)}x${Math.round(height)}: ${el.ariaLabel || el.textContent.trim().slice(0, 40)}`);
    }
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim();
    const el = walker.currentNode.parentElement;
    if (!text || !visible(el) || el.closest("script, style, option, [aria-hidden=true], :disabled, svg")) continue;
    const style = getComputedStyle(el);
    if (parseFloat(style.fontSize) < 13) found.add(`size ${style.fontSize}: ${text.slice(0, 40)}`);
    const layers = [];
    for (let node = el; node; node = node.parentElement) layers.unshift(rgba(getComputedStyle(node).backgroundColor));
    const background = layers.reduce((under, layer) => over(layer, under), [255, 255, 255]);
    const [a, b] = [luminance(over(rgba(style.color), background)), luminance(background)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio < 4.5 && !["transparent", "rgba(0, 0, 0, 0)"].includes(style.color)) found.add(`contrast ${ratio.toFixed(1)}: ${text.slice(0, 40)}`);
  }
  return [...found];
};

test("text is readable and controls are easy to tap on a phone", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    await page.waitForFunction(() => window.Clerk?.session);
    const create = async () => (await asUser(page, "POST", "/api/sessions", { scenarioId: "viva" })).body.session.id;
    const id = await create();
    expect((await asAgent("POST", `/api/agent/sessions/${id}/start`)).status).toBe(200);
    await asAgent("POST", `/api/sessions/${id}/transcript`, {
      segments: [
        { speaker: "agent", text: "Tell me about your project.", start: 0, end: 3 },
        { speaker: "user", text: "Um, I basically build, um, web applications for small companies and I like it.", start: 4, end: 14 },
      ],
    });
    await asUser(page, "POST", `/api/sessions/${id}/end`);
    expect((await asAgent("POST", `/api/sessions/${id}/complete`)).status).toBe(200);
    const lobby = await create();
    const pages = ["/dashboard", "/dashboard/history", "/dashboard/notebook", "/dashboard/settings", `/sessions/${id}`, `/practice/${lobby}`];
    const contrastOnly = ["/", "/dashboard/practice", "/mentor", "/privacy"];
    const found = {};
    for (const theme of ["light", "dark"]) {
      for (const path of [...contrastOnly, ...pages]) {
        await page.goto(`${WEB_URL}${path}`);
        await page.evaluate((value) => localStorage.setItem("theme", value), theme);
        await page.reload();
        await expect(page.locator("main").first()).toBeVisible();
        await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important}" });
        await page.evaluate(() => document.querySelectorAll("details").forEach((el) => { el.open = true; }));
        const list = (await page.evaluate(problems)).filter((problem) => problem.startsWith("contrast") || !contrastOnly.includes(path));
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (wide > 0) list.push(`overflow ${wide}`);
        if (list.length) found[`${theme} ${path.replace(/[0-9a-f-]{36}/, "id")}`] = list;
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${theme}${path.replace(/[0-9a-f-]{36}/, "").replaceAll("/", "-")}.png`, fullPage: true });
      }
    }
    expect(found).toEqual({});
    await expect(page.getByRole("button", { name: "Start the call" })).toBeInViewport();
    await expect(page.getByText("Use headphones")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  } finally {
    await user.remove();
  }
});
