import { expect, test } from "@playwright/test";
import { API_URL, WEB_URL } from "./env.mjs";
import { callFixture } from "./call-fixture.mjs";
import { asAgent, asUser, clerkToken, createTestUser, scenarioFor, signIn } from "./helpers.mjs";

test("the report has the replay when the first recording upload fails", async ({ page, context }) => {
  const user = await createTestUser();
  try {
    await signIn(page, user.email);
    const auth = await context.newPage();
    await auth.goto(`${WEB_URL}/dashboard`);
    await auth.waitForFunction(() => window.Clerk?.session);
    await page.exposeFunction("__e2eToken", () => clerkToken(auth));
    const { body } = await asUser(auth, "POST", "/api/sessions", { scenarioId: "job-interview" });
    const { id } = body.session;
    const url = `${WEB_URL}/practice/${id}`;

    const uploads = [];
    page.on("response", (r) => {
      if (r.request().method() === "PUT" && r.url().includes(`/${id}/recording?`)) uploads.push(r.status());
    });
    let failed = false;
    await page.route(`**/api/sessions/${id}/recording?*`, (route) => {
      if (failed || route.request().method() !== "PUT") return route.continue();
      failed = true;
      return route.fulfill({
        status: 503,
        headers: { "access-control-allow-origin": WEB_URL },
        json: { error: { code: "unavailable", message: "Try again" } },
      });
    });

    await page.addInitScript(() => {
      window.__simulateRoom = true;
      window.__simulateMicrophone = () => {
        const context = new AudioContext();
        const destination = context.createMediaStreamDestination();
        const tone = context.createOscillator();
        tone.connect(destination);
        tone.start();
        return { source: "microphone", trackSid: "e2e", track: { mediaStreamTrack: destination.stream.getAudioTracks()[0] } };
      };
    });
    await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: '<div id="app"></div>' }));
    await page.goto(url);
    await page.addScriptTag({
      content: await callFixture({ apiUrl: API_URL, sessionId: id, scenario: await scenarioFor("job-interview"), authenticated: true }),
    });
    await page.getByRole("button", { name: "Start the call" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-joined", "true");
    expect((await asAgent("POST", `/api/agent/sessions/${id}/start`)).status).toBe(200);
    const spoken = await asAgent("POST", `/api/sessions/${id}/transcript`, {
      segments: [
        { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 1 },
        { speaker: "user", text: "I build websites for small businesses in Lahore.", start: 1, end: 2 },
      ],
    });
    expect(spoken.status).toBe(202);
    await page.waitForTimeout(2_000);

    await page.getByRole("button", { name: "End call" }).click();
    await page.waitForURL(`${WEB_URL}/sessions/${id}`);
    expect(uploads[0]).toBe(503);
    expect((await asAgent("POST", `/api/sessions/${id}/complete`)).status).toBe(200);
    await expect(page.getByText("overall score")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Replay your call")).toBeVisible();
    expect(uploads).toEqual([503, 201]);
  } finally {
    await user.remove();
  }
});
