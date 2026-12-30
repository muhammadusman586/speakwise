import http from "node:http";
import { expect, test } from "@playwright/test";
import { COACH_PORT, WEB_URL } from "./env.mjs";
import { asAgent, asUser, createTestUser, signIn } from "./helpers.mjs";

const HEADER = "x-vercel-ip-timezone";
const zones = [
  { zone: "Asia/Karachi", offset: "+05:00" },
  { zone: "Pacific/Kiritimati", offset: "+14:00" },
];

const analysis = (level) => ({
  level,
  summary: "You explained your work clearly.",
  grammarScore: 70,
  structureScore: 70,
  structureFeedback: "Start with your main point.",
  corrections: [{ original: "they builds online shops", corrected: "they build online shops", explanation: "Say it this way.", type: "agreement" }],
  betterAnswers: [],
  wordUpgrades: [],
});

async function finishCall(page, scenarioId, at) {
  const headers = { "x-e2e-now": new Date(at).toISOString() };
  const { id } = (await asUser(page, "POST", "/api/sessions", { scenarioId }, headers)).body.session;
  const path = `/api/sessions/${id}`;
  await asAgent("POST", `/api/agent/sessions/${id}/start`, undefined, headers);
  await asAgent(
    "POST",
    `${path}/transcript`,
    {
      segments: [
        { speaker: "agent", text: "Tell me about your work.", start: 0, end: 3 },
        { speaker: "user", text: "My team has four people and they builds online shops for small companies in many different cities.", start: 4, end: 14 },
      ],
    },
    headers,
  );
  await asUser(page, "POST", `${path}/end`, undefined, headers);
  expect((await asAgent("POST", `${path}/complete`, undefined, headers)).status).toBe(200);
  await expect.poll(async () => (await asUser(page, "GET", path)).body.session.report?.language?.status).toBe("ready");
  return id;
}

for (const { zone, offset } of zones) {
  test.describe(zone, () => {
    test.use({ timezoneId: zone });

    test("dates, greeting and streak follow the learner, not the UTC server", async ({ page, context }) => {
      test.setTimeout(180_000);
      const levels = ["A2", "B1", "B1"];
      const coach = http.createServer((req, res) => {
        req.resume();
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(analysis(levels.shift())) } }] }));
      });
      await new Promise((resolve, reject) => coach.once("error", reject).listen(COACH_PORT, resolve));
      const user = await createTestUser();
      try {
        const errors = [];
        const refreshes = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => {
          if (message.type() === "error" && /react error|hydrat/i.test(message.text())) errors.push(message.text());
        });
        page.on("request", (request) => {
          const headers = request.headers();
          if (headers.rsc && !headers["next-router-prefetch"] && !headers["next-router-segment-prefetch"] && request.url().startsWith(WEB_URL)) refreshes.push(request.url());
        });

        await page.goto(`${WEB_URL}/sign-in`);
        await expect.poll(async () => (await context.cookies(WEB_URL)).find((c) => c.name === "time-zone")?.value).toBe(zone);
        const cookie = (await context.cookies(WEB_URL)).find((c) => c.name === "time-zone");
        expect(cookie).toMatchObject({ path: "/", sameSite: "Lax", secure: false });
        expect(cookie.expires).toBeLessThanOrEqual(Date.now() / 1000 + 31536000);
        await signIn(page, user.email);
        await page.waitForFunction(() => window.Clerk?.session);

        const day = (ago) => new Date(Date.now() + parseInt(offset) * 36e5 - ago * 864e5).toISOString().slice(0, 10);
        const short = (ago) => String(Number(day(ago).slice(8)));
        const first = await finishCall(page, "placement", `${day(2)}T02:00:00${offset}`);
        await finishCall(page, "placement", `${day(1)}T20:00:00${offset}`);
        await finishCall(page, "daily-drill", `${day(1)}T21:00:00${offset}`);

        const welcome = page.locator("[data-name=welcome]");
        const recent = page.locator("[data-name=recent]");
        const settled = async () => {
          await page.waitForLoadState("networkidle");
          await page.waitForTimeout(500);
        };
        const open = async (path, expected) => {
          await page.goto("about:blank");
          refreshes.length = 0;
          const html = await (await page.goto(`${WEB_URL}${path}`)).text();
          await settled();
          expect(refreshes, `refreshes on ${path}`).toHaveLength(expected);
          return html;
        };
        const overviewIsRight = async () => {
          const { today, hour } = await page.evaluate(() => ({
            today: new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
            hour: new Date().getHours(),
          }));
          await expect(welcome.getByText(today, { exact: true })).toBeVisible();
          await expect(welcome.getByRole("heading")).toHaveText(new RegExp(`^${hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}`));
          await expect(page.locator("[data-name=drill]")).toContainText("2-day streak");
          await expect(page.locator("[data-name=drill]")).toContainText("Today's drill");
          await expect(recent).toContainText(new RegExp(`${short(1)} \\w+,? 9:00\\s?pm`, "i"));
          await expect(recent).toContainText(new RegExp(`${short(2)} \\w+,? 2:00\\s?am`, "i"));
        };

        await open("/dashboard", 0);
        await context.clearCookies({ name: "time-zone" });
        await open("/dashboard", 1);
        await overviewIsRight();
        expect(await open("/dashboard", 0)).toContain("2-day streak");
        await overviewIsRight();

        await context.clearCookies({ name: "time-zone" });
        const addHeader = (value) => page.route(`${WEB_URL}/dashboard`, (route) => route.continue({ headers: { ...route.request().headers(), [HEADER]: value } }));
        await addHeader(zone);
        expect(await open("/dashboard", 0)).toContain("2-day streak");
        await overviewIsRight();
        await page.unroute(`${WEB_URL}/dashboard`);

        await context.addCookies([{ name: "time-zone", value: "Mars/Base", url: WEB_URL }]);
        await addHeader("%E0%A4%A");
        await open("/dashboard", 1);
        await overviewIsRight();
        await page.unroute(`${WEB_URL}/dashboard`);

        await page.locator("[data-name=score-trend] svg.recharts-surface").hover({ position: { x: 60, y: 100 } });
        await expect(page.locator("[data-name=score-trend]")).toContainText(new RegExp(`Call #1 · ${short(2)} `));

        await open("/dashboard/history", 0);
        await expect(page.locator("main")).toContainText(new RegExp(`${short(1)} \\w+,? 9:00\\s?pm`, "i"));

        await open("/dashboard/notebook", 0);
        await page.locator("main summary").click();
        await expect(page.locator("main details")).toContainText(new RegExp(`Last seen ${short(1)} `));
        await expect(page.locator("main details")).toContainText("21:00");
        await expect(page.locator("main details")).toContainText("02:00");

        await open("/dashboard/settings", 0);
        await expect(page.getByRole("list", { name: "Your level over time" })).toHaveText(new RegExp(`^A2 ${short(2)} \\w+B1 ${short(1)} \\w+$`));

        await open(`/sessions/${first}`, 0);
        await expect(page.locator("h1 time")).toHaveText(new RegExp(`^${short(2)} `));

        await page.addInitScript(() => {
          const real = Intl.DateTimeFormat.prototype.resolvedOptions;
          Intl.DateTimeFormat.prototype.resolvedOptions = function () {
            return { ...real.call(this), timeZone: "Mars/Base" };
          };
        });
        await open("/dashboard", 1);
        await page.getByRole("link", { name: "View all" }).click();
        await page.waitForURL(/history$/);
        await page.goBack();
        await expect(welcome).toBeVisible();
        await settled();
        expect(refreshes.filter((url) => new URL(url).pathname === "/dashboard").length).toBeLessThanOrEqual(1);

        expect(errors).toEqual([]);
      } finally {
        coach.close();
        await user.remove();
      }
    });
  });
}
