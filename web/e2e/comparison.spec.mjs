import { expect, test } from "@playwright/test";
import { API_URL, WEB_URL } from "./env.mjs";
import { asAgent, asUser, clerkToken, createTestUser, scenarioFor, signIn } from "./helpers.mjs";

async function silentRecording(page) {
  const bytes = await page.evaluate(async () => {
    const context = new AudioContext();
    const destination = context.createMediaStreamDestination();
    const silence = context.createConstantSource();
    silence.offset.value = 0;
    silence.connect(destination);
    silence.start();
    const recorder = new MediaRecorder(destination.stream, { mimeType: "audio/webm" });
    const data = new Promise((resolve) => { recorder.ondataavailable = (event) => resolve(event.data); });
    recorder.start();
    silence.onended = () => recorder.stop();
    silence.stop(context.currentTime + 7);
    const blob = await data;
    await context.close();
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  return Buffer.from(bytes);
}

async function finish(page, audio, text) {
  const scenarioId = "job-interview";
  const { openingLine } = await scenarioFor(scenarioId);
  const { body } = await asUser(page, "POST", "/api/sessions", { scenarioId });
  const { id } = body.session;
  const path = `/api/sessions/${id}`;
  expect((await asAgent("POST", `/api/agent/sessions/${id}/start`)).status).toBe(200);
  expect((await asAgent("POST", `${path}/transcript`, { segments: [
    { speaker: "agent", text: openingLine, start: 0, end: 1 },
    { speaker: "user", text, start: 1, end: 4 },
    { speaker: "agent", text: "Tell me more.", start: 4, end: 6 },
  ] })).status).toBe(202);
  const split = Math.floor(audio.length / 2);
  for (const [part, data] of [audio.subarray(0, split), audio.subarray(split)].entries()) {
    const response = await page.request.put(`${API_URL}${path}/recording?offsetSec=1&durationSec=7&part=${part}&parts=2`, {
      headers: { authorization: `Bearer ${await clerkToken(page)}`, "content-type": "audio/webm" },
      data,
    });
    expect(response.status()).toBe(part ? 201 : 202);
  }
  await asUser(page, "POST", `${path}/end`);
  expect((await asAgent("POST", `${path}/complete`)).status).toBe(200);
  await expect.poll(async () => (await asUser(page, "GET", path)).body.session.report?.language?.status ?? "none", { timeout: 20_000 }).not.toBe("pending");
  return id;
}

test("compares recorded opening answers and plays only the selected answer", async ({ page }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    await page.waitForFunction(() => window.Clerk?.session);
    const audio = await silentRecording(page);
    const first = await finish(page, audio, "Um, I build websites for small businesses in Lahore.");
    const latest = await finish(page, audio, "I help local shops take orders online and manage deliveries.");
    const card = page.getByRole("region", { name: "Then and now" });
    const response = page.waitForResponse((r) => r.url().endsWith(`/${first}/comparison`));
    await page.goto(`${WEB_URL}/sessions/${first}`);
    expect(await (await response).json()).toEqual({ comparison: null });
    await expect(card).toHaveCount(0);
    const replay = page.locator('[data-slot="card"]').filter({ hasText: "Replay your call" });
    const together = replay.getByRole("button", { name: '"um" at 0:01, Too fast at 0:01' });
    const heard = replay.getByRole("status");
    await together.click();
    await expect(heard).toContainText("Too fast");
    await together.click();
    await expect(heard).toContainText("um");
    await together.press("Enter");
    await expect(heard).toContainText("Too fast");
    await together.press("Space");
    await expect(heard).toContainText("um");

    const downloads = [];
    page.on("request", (r) => {
      if (r.url().includes(`/${first}/recording?`)) downloads.push(r.url());
    });
    await page.goto(`${WEB_URL}/sessions/${latest}`);
    await expect(card).toBeVisible();
    await expect(card).toContainText("20 fillers/min");
    await expect(card).toContainText("0 fillers/min");
    const timeline = replay.getByRole("slider");
    const marker = replay.getByRole("button", { name: /Too fast at/ });
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate((value) => document.documentElement.classList.toggle("dark", value === "dark"), theme);
        await expect(card).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        for (const button of await card.getByRole("button").all()) {
          const box = await button.boundingBox();
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        }
        await expect(timeline.getByRole("button")).toHaveCount(0);
        const target = await marker.boundingBox();
        expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(24);
        if (process.env.SHOTS) {
          await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
          await card.screenshot({ path: `${process.env.SHOTS}/comparison-${width}-${theme}.png` });
        }
      }
    }
    expect(downloads).toHaveLength(0);
    const button = (name) => card.getByRole("button", { name });
    const olderAudio = `**/sessions/${first}/recording?*`;
    await page.route(olderAudio, (route) => route.fulfill({ status: 404 }));
    await button("Play first call").click();
    await expect(card.getByRole("alert")).toHaveText("Couldn’t play this clip.");
    await page.unroute(olderAudio);
    const full = replay.locator("audio");
    const play = replay.getByRole("button", { name: "Play", exact: true });
    const players = card.locator("audio");
    const pending = [];
    await page.route(olderAudio, (route) => { pending.push(route); });
    await button("Play first call").click();
    await expect.poll(() => pending.length).toBe(2);
    await expect(button("Cancel first call")).toBeVisible();
    await play.click();
    await expect(button("Play first call")).toBeVisible();
    await Promise.all(pending.map(async (route) => {
      await route.continue();
      const response = await route.request().response();
      await response.finished();
    }));
    await page.unroute(olderAudio);
    await expect(full).toHaveJSProperty("paused", false);
    await expect(players.first()).toHaveJSProperty("paused", true);
    await expect.poll(() => full.evaluate((el) => el.currentTime)).toBeGreaterThan(0.3);
    await expect(button("Play first call")).toBeVisible();

    downloads.length = 0;
    await button("Play first call").press("Enter");
    await expect(button("Pause first call")).toBeVisible();
    expect(downloads).toHaveLength(2);
    await expect(full).toHaveJSProperty("paused", true);
    const position = await players.first().evaluate((el) => el.currentTime);
    expect(position).toBeGreaterThanOrEqual(2);
    expect(position).toBeLessThan(3);
    await button("Play this call").click();
    await expect(button("Pause this call")).toBeVisible();
    await expect(players.first()).toHaveJSProperty("paused", true);
    await expect(players.last()).toHaveJSProperty("paused", false);
    await expect(button("Play this call")).toBeVisible({ timeout: 6000 });
    await expect(players.last()).toHaveJSProperty("paused", true);
    expect(await players.last().evaluate((el) => el.currentTime)).toBeCloseTo(2, 1);

    for (const control of [play, marker, timeline]) {
      await button("Play this call").click();
      await expect(button("Pause this call")).toBeVisible();
      await expect(full).toHaveJSProperty("paused", true);
      const stopped = await full.evaluate((el) => el.currentTime);
      await control.click();
      await expect(full).toHaveJSProperty("paused", false);
      await expect(players.last()).toHaveJSProperty("paused", true);
      await expect(button("Play this call")).toBeVisible();
      if (control === play) expect(await full.evaluate((el) => el.currentTime)).toBeGreaterThanOrEqual(stopped);
    }

    const at = () => full.evaluate((el) => el.currentTime);
    const end = Number(await timeline.getAttribute("aria-valuemax"));
    for (const key of ["Enter", "Space"]) {
      await replay.getByRole("button", { name: "Pause", exact: true }).click();
      await timeline.press("End");
      await expect(timeline).toHaveAttribute("aria-valuenow", String(end));
      await expect.poll(at).toBeGreaterThan(6);
      await timeline.press("ArrowLeft");
      await expect(timeline).toHaveAttribute("aria-valuenow", String(end - 5));
      await timeline.press("Home");
      await expect(timeline).toHaveAttribute("aria-valuenow", "0");
      await expect.poll(at).toBeCloseTo(1, 1);
      await timeline.press("End");
      await expect.poll(at).toBeGreaterThan(6);
      await expect(full).toHaveJSProperty("paused", true);
      await marker.press(key);
      await expect(full).toHaveJSProperty("paused", false);
      const landed = await at();
      expect(landed).toBeGreaterThanOrEqual(1);
      expect(landed).toBeLessThan(2);
    }

    await page.route(`**/sessions/${latest}/comparison`, (route) => route.fulfill({ status: 500 }));
    const failure = page.waitForResponse((r) => r.url().endsWith(`/${latest}/comparison`));
    await page.reload();
    expect((await failure).status()).toBe(500);
    await expect(card).toHaveCount(0);
    await expect(page.getByText("Replay your call")).toBeVisible();
    await expect(page.getByText("Call report")).toBeVisible();
    await page.route(`**/sessions/${latest}/replay`, (route) => route.fulfill({ status: 500 }));
    await page.reload();
    await expect(replay.getByRole("alert")).toBeVisible();
  } finally {
    await user.remove();
  }
});
