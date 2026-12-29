import http from "node:http";
import { expect, test } from "@playwright/test";
import { API_URL, COACH_PORT, WEB_URL } from "./env.mjs";
import { asAgent, asUser, clerkToken, createTestUser, scenarioFor, signIn, silentRecording } from "./helpers.mjs";

const segments = [
  { speaker: "user", text: "Maybe I am working here since two years and I build websites.", start: 1, end: 3 },
  { speaker: "agent", text: "Tell me more.", start: 3, end: 3.5 },
  { speaker: "user", text: "My team is having four people.", start: 3.5, end: 5 },
  { speaker: "agent", text: "What do they build?", start: 5, end: 5.5 },
  { speaker: "user", text: "Um, they builds online shops.", start: 6, end: 8 },
];
const correction = (original, corrected) => ({ original, corrected, explanation: "Say it this way.", type: "tense" });
const analysis = {
  level: "B1",
  summary: "You explained your work clearly.",
  grammarScore: 70,
  structureScore: 70,
  structureFeedback: "Start with your main point.",
  corrections: [
    correction("I am working here since two years", "I have been working here for two years"),
    correction("My team is having four people", "My team has four people"),
    correction("they builds online shops", "they build online shops"),
  ],
  betterAnswers: [],
  wordUpgrades: [],
};

let user;
let coach;
let waiting;
let failing;
let audio;

const answer = (res) => {
  res.writeHead(failing ? 500 : 200, { "content-type": "application/json" });
  res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(analysis) } }] }));
};

const finishCheck = async ({ fail = false } = {}) => {
  await expect.poll(() => waiting.length).toBeGreaterThan(0);
  failing = fail;
  waiting.splice(0).forEach(answer);
};

test.beforeEach(async ({ page }) => {
  waiting = [];
  failing = false;
  coach = http.createServer((req, res) => {
    req.resume();
    if (failing) answer(res);
    else waiting.push(res);
  });
  await new Promise((resolve, reject) => coach.once("error", reject).listen(COACH_PORT, resolve));
  user = await createTestUser();
  await signIn(page, user.email);
  await page.waitForFunction(() => window.Clerk?.session);
  audio ??= await silentRecording(page, 12);
});

test.afterEach(async () => {
  coach.closeAllConnections();
  await new Promise((resolve) => coach.close(resolve));
  await user?.remove();
});

async function finishCall(page, recorded = true) {
  const { openingLine } = await scenarioFor("job-interview");
  const { body } = await asUser(page, "POST", "/api/sessions", { scenarioId: "job-interview" });
  const path = `/api/sessions/${body.session.id}`;
  expect((await asAgent("POST", `/api/agent${path.slice(4)}/start`)).status).toBe(200);
  const spoken = await asAgent("POST", `${path}/transcript`, { segments: [{ speaker: "agent", text: openingLine, start: 0, end: 1 }, ...segments] });
  expect(spoken.status).toBe(202);
  if (recorded) await saveRecording(page, body.session.id);
  await asUser(page, "POST", `${path}/end`);
  expect((await asAgent("POST", `${path}/complete`)).status).toBe(200);
  return body.session.id;
}

async function saveRecording(page, id) {
  const response = await page.request.put(`${API_URL}/api/sessions/${id}/recording?offsetSec=0&durationSec=12`, {
    headers: { authorization: `Bearer ${await clerkToken(page)}`, "content-type": "audio/webm" },
    data: audio,
  });
  expect(response.status()).toBe(201);
}

function watch(page, id) {
  const requests = { recording: 0, replay: 0 };
  page.on("request", (r) => {
    if (r.method() !== "GET") return;
    if (r.url().includes(`/${id}/recording`)) requests.recording++;
    if (r.url().endsWith(`/${id}/replay`)) requests.replay++;
  });
  return requests;
}

function card(page) {
  const replay = page.locator('[data-slot="card"]').filter({ hasText: "Replay your call", visible: true });
  return {
    replay,
    audio: replay.locator("audio"),
    checking: page.getByText("Your coach is checking your English…"),
    filter: (name) => replay.getByRole("button", { name: new RegExp(`^${name} \\d+$`) }),
    mark: (name) => replay.getByRole("button", { name }),
    at: () => replay.locator("audio").evaluate((el) => el.currentTime),
  };
}

const shot = async (locator, name) => {
  if (!process.env.SHOTS) return;
  const page = locator.page();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.classList.toggle("dark", value === "dark"), theme);
      await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await locator.screenshot({ path: `${process.env.SHOTS}/${name}-${width}-${theme}.png`, animations: "disabled" });
    }
  }
};

async function listen(page, id) {
  const ui = card(page);
  await page.goto(`${WEB_URL}/sessions/${id}`);
  await expect(ui.checking).toBeVisible();
  await expect(ui.filter("Grammar")).toHaveCount(0);
  await ui.filter("Unsure words").click();
  const mark = ui.mark(/"um" at 0:06/);
  await mark.press("Enter");
  await expect(ui.replay.getByRole("status")).toHaveText('"um"Filler word');
  await expect(ui.audio).toHaveJSProperty("paused", false);
  await expect.poll(ui.at).toBeGreaterThan(5);
  await page.evaluate(() => {
    window.audioEvents = [];
    window.cardLost = false;
    const audio = document.querySelector("audio[src]");
    window.firstAudio = audio;
    for (const name of ["pause", "seeking", "emptied"]) audio.addEventListener(name, () => window.audioEvents.push(name));
    new MutationObserver(() => { if (!audio.isConnected) window.cardLost = true; }).observe(document.body, { childList: true, subtree: true });
  });
  await ui.audio.evaluate((el) => { el.playbackRate = 0.5; });
  return { ...ui, before: await ui.at() };
}

async function expectUndisturbed(page, ui) {
  await expect(ui.audio).toHaveJSProperty("paused", false);
  expect(await ui.at()).toBeGreaterThan(ui.before);
  expect(await page.evaluate(() => ({ events: window.audioEvents, lost: window.cardLost, same: document.querySelector("audio[src]") === window.firstAudio }))).toEqual({ events: [], lost: false, same: true });
  await expect(ui.filter("Unsure words")).toHaveAttribute("aria-pressed", "false");
  await expect(ui.replay.getByRole("status")).toHaveText('"um"Filler word');
  await expect(ui.mark(/"um" at 0:06/)).toBeFocused();
  await expect(ui.replay.getByRole("alert")).toHaveCount(0);
}

test("grammar marks join the replay without disturbing it", async ({ page }) => {
  const id = await finishCall(page);
  const requests = watch(page, id);
  const ui = await listen(page, id);
  await finishCheck();
  await expect(ui.filter("Grammar")).toBeVisible({ timeout: 10_000 });
  await expect(ui.checking).toHaveCount(0);
  for (const name of [/Grammar at 0:01/, /^Grammar at 0:03$/, /"um" at 0:06, Grammar at 0:06/]) await expect(ui.mark(name)).toHaveCount(1);
  await expectUndisturbed(page, ui);
  expect(requests).toEqual({ recording: 1, replay: 2 });
  await shot(ui.replay, "replay-after-check");
});

test("a failed marker refetch keeps the replay as it was", async ({ page }) => {
  const id = await finishCall(page);
  const requests = watch(page, id);
  const ui = await listen(page, id);
  await page.route(`**/sessions/${id}/replay`, (route) => route.fulfill({ status: 500 }));
  const refused = page.waitForResponse((r) => r.url().endsWith(`/${id}/replay`));
  await finishCheck();
  expect((await refused).status()).toBe(500);
  await expect(ui.checking).toHaveCount(0);
  await expect(ui.filter("Fillers")).toBeVisible();
  await expect(ui.filter("Grammar")).toHaveCount(0);
  await expectUndisturbed(page, ui);
  expect(requests).toEqual({ recording: 1, replay: 2 });
});

test("Try again keeps the replay through failed, pending and ready", async ({ page }) => {
  const id = await finishCall(page);
  const requests = watch(page, id);
  const ui = await listen(page, id);
  await finishCheck({ fail: true });
  const again = page.getByRole("button", { name: "Try again" });
  await expect(again).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => requests.replay).toBe(2);
  await expectUndisturbed(page, ui);
  failing = false;
  await again.evaluate((el) => el.click());
  await expect(ui.checking).toBeVisible();
  await finishCheck();
  await expect(ui.filter("Grammar")).toBeVisible({ timeout: 10_000 });
  await expectUndisturbed(page, ui);
  expect(requests).toEqual({ recording: 1, replay: 4 });
});

test("a finished check retries a replay that failed or had no recording yet", async ({ page }) => {
  const failed = await finishCall(page);
  const ui = card(page);
  await page.route(`**/sessions/${failed}/replay`, (route) => route.fulfill({ status: 500 }));
  await page.goto(`${WEB_URL}/sessions/${failed}`);
  await expect(ui.replay.getByRole("alert")).toBeVisible();
  await page.unroute(`**/sessions/${failed}/replay`);
  await finishCheck();
  await expect(ui.filter("Grammar")).toBeVisible({ timeout: 10_000 });
  await expect(ui.replay.getByRole("alert")).toHaveCount(0);

  const late = await finishCall(page, false);
  const thenAndNow = page.getByRole("region", { name: "Then and now" });
  const loaded = page.waitForResponse((r) => r.url().endsWith(`/${late}/comparison`));
  await page.goto(`${WEB_URL}/sessions/${late}`);
  await loaded;
  await expect(ui.checking).toBeVisible();
  await expect(ui.replay).toHaveCount(0);
  await saveRecording(page, late);
  await finishCheck();
  await expect(ui.filter("Grammar")).toBeVisible({ timeout: 10_000 });
  await expect(thenAndNow).toBeVisible();
});

test("a slow first response neither replaces newer marks nor downloads the recording again", async ({ page }) => {
  const id = await finishCall(page);
  const requests = watch(page, id);
  const ui = card(page);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let first = true;
  await page.route(`**/sessions/${id}/replay`, async (route) => {
    if (!first) return route.continue();
    first = false;
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  });
  await page.goto(`${WEB_URL}/sessions/${id}`);
  await expect(ui.checking).toBeVisible();
  await finishCheck();
  await expect(ui.filter("Grammar")).toBeVisible({ timeout: 10_000 });
  const older = page.waitForResponse((r) => r.url().endsWith(`/${id}/replay`));
  release();
  await (await older).finished();
  await page.waitForTimeout(500);
  await expect(ui.filter("Grammar")).toBeVisible();
  expect(requests).toEqual({ recording: 1, replay: 2 });
});

test("Then and now keeps playing, and another report starts fresh", async ({ page }) => {
  const first = await finishCall(page);
  await finishCheck();
  await expect.poll(async () => (await asUser(page, "GET", `/api/sessions/${first}`)).body.session.report.language.status).toBe("ready");
  const latest = await finishCall(page);
  const ui = card(page);
  await page.goto(`${WEB_URL}/sessions/${latest}`);
  await expect(ui.checking).toBeVisible();
  const thenAndNow = page.getByRole("region", { name: "Then and now" });
  await thenAndNow.getByRole("button", { name: "Play this call" }).click();
  await expect(thenAndNow.getByRole("button", { name: "Pause this call" })).toBeVisible();
  await thenAndNow.locator("audio").last().evaluate((el) => {
    el.playbackRate = 0.1;
    window.clipEvents = [];
    for (const name of ["pause", "seeking", "emptied"]) el.addEventListener(name, () => window.clipEvents.push(name));
  });
  await finishCheck();
  await expect(ui.filter("Grammar")).toBeVisible({ timeout: 10_000 });
  await expect(thenAndNow.getByRole("button", { name: "Pause this call" })).toBeVisible();
  expect(await page.evaluate(() => window.clipEvents)).toEqual([]);

  await ui.filter("Unsure words").click();
  await page.route(`**/sessions/${first}/replay`, () => undefined);
  const asked = page.waitForRequest((r) => r.url().endsWith(`/${first}/replay`));
  await page.evaluate((id) => window.next.router.push(`/sessions/${id}`), first);
  await asked;
  await expect(ui.replay).toHaveCount(0);

  await page.route(`**/sessions/${latest}/replay`, (route) => route.fulfill({ status: 500 }));
  const refused = page.waitForResponse((r) => r.url().endsWith(`/${latest}/replay`));
  await page.goBack();
  expect((await refused).status()).toBe(500);
  await expect(ui.filter("Grammar")).toBeVisible();
  await expect(ui.filter("Unsure words")).toHaveAttribute("aria-pressed", "false");
  await ui.replay.getByRole("slider").press("Home");
  await ui.replay.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(ui.at).toBeGreaterThan(0.3);
});
