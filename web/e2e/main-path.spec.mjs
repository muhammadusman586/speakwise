import { expect, test } from "@playwright/test";
import { API_URL, WEB_URL } from "./env.mjs";
import { callFixture } from "./call-fixture.mjs";
import { asAgent, asUser, clerkToken, createTestUser, scenarioFor, signIn } from "./helpers.mjs";

const answer = "Um, I am a software engineer and I basically build web applications for small companies every day.";

let user;

test.beforeEach(async () => {
  user = await createTestUser();
});

test.afterEach(async () => {
  await user?.remove();
});

test("sign in, pick a goal, practise a simulated call, read the report and delete the call", async ({ page, context }) => {
  await signIn(page, user.email);
  const auth = await context.newPage();
  await auth.goto(`${WEB_URL}/dashboard`);
  await auth.waitForFunction(() => window.Clerk?.session);
  await page.exposeFunction("__e2eToken", () => clerkToken(auth));

  await page.goto(`${WEB_URL}/dashboard`);
  await expect(page.getByRole("heading", { name: "What do you want to practise?" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByText(/streak/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Job interview" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Client call" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  expect((await asUser(auth, "GET", "/api/me/profile")).body.profile).toMatchObject({ goal: null, firstSpokenAt: null });

  await page.getByRole("button", { name: "Job interview" }).click();
  await page.waitForURL(/\/practice\/[0-9a-f-]{36}$/);
  const url = page.url();
  const id = url.split("/").pop();

  await expect(page.getByRole("heading", { name: "Job interview" })).toBeVisible();
  await expect(page.getByText("First question", { exact: true })).toBeVisible();
  await expect(page.locator('a[href="/mentor"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Start the call" })).toBeInViewport();

  await page.addInitScript(() => { window.__simulateRoom = true; });
  await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: '<div id="app"></div>' }));
  await page.goto(url);
  await page.addScriptTag({
    content: await callFixture({ apiUrl: API_URL, sessionId: id, scenario: await scenarioFor("job-interview"), authenticated: true }),
  });
  await page.getByLabel("Job title").fill("Teacher");
  await page.getByRole("button", { name: "Start the call" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-joined", "true");
  expect((await asUser(auth, "GET", `/api/sessions/${id}`)).body.session.targetRole).toBe("Teacher");
  await expect(page.getByRole("button", { name: "End call" })).toBeVisible();

  expect((await asUser(auth, "GET", "/api/me/profile")).body.profile).toMatchObject({ goal: "job-interview", firstSpokenAt: null });

  expect((await asAgent("POST", `/api/agent/sessions/${id}/start`)).status).toBe(200);
  const spoken = await asAgent("POST", `/api/sessions/${id}/transcript`, {
    segments: [
      { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 3 },
      { speaker: "user", text: answer, start: 4, end: 14 },
    ],
  });
  expect(spoken.status).toBe(202);

  expect((await asUser(auth, "GET", "/api/me/profile")).body.profile.firstSpokenAt).not.toBeNull();

  await page.unroute(url);
  await page.getByRole("button", { name: "End call" }).click();
  await page.waitForURL(`${WEB_URL}/sessions/${id}`);
  expect((await asAgent("POST", `/api/sessions/${id}/complete`)).status).toBe(200);

  await expect(page.getByText("Call report")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("overall score")).toBeVisible();
  await expect(page.getByText("overall score").locator("..")).toHaveText(/overall score\d+ \/ 100/);
  await expect(page.getByText("Replay your call")).toHaveCount(0);
  await expect(page.locator("details[open]")).toHaveCount(0);
  await expect(page.getByText("Filler words", { exact: true })).toBeHidden();
  await page.getByText("Numbers", { exact: true }).click();
  await expect(page.getByText("Filler words", { exact: true })).toBeVisible();
  await expect(page.getByText("Replace \"um\"")).toBeVisible();
  await expect(page.getByText("Words per minute", { exact: true })).toBeVisible();
  await page.getByText("Transcript", { exact: true }).click();
  await expect(page.getByText(answer, { exact: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBe(0);

  await page.getByRole("button", { name: "Delete call" }).first().click();
  await expect(page.getByText("Delete this call?")).toBeVisible();
  await page.getByRole("button", { name: "Delete call" }).last().click();
  await page.waitForURL(`${WEB_URL}/dashboard/history`);
  await expect(page.locator(`a[href="/sessions/${id}"]`)).toHaveCount(0);

  await page.goto(`${WEB_URL}/dashboard`);
  await expect(page.getByRole("heading", { name: "What do you want to practise?" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Practice", exact: true })).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link")).toHaveText(["Practice", "History", "Notebook"]);
  for (const link of await menu.getByRole("link").all()) await expect(link).toBeInViewport();
  if (page.viewportSize().width === 390) {
    const bar = await menu.boundingBox();
    expect(bar.y + bar.height).toBeCloseTo(page.viewportSize().height);
  }
  await expect(page.getByRole("heading", { name: "Job interview" })).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForURL(/\/practice\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Job interview" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start the call" })).toBeInViewport();
  await page.goto(`${WEB_URL}/dashboard`);
  await page.locator(".cl-userButtonTrigger").click();
  await page.getByText("Level & language", { exact: true }).click();
  await expect(page).toHaveURL(`${WEB_URL}/dashboard/settings`);
  await expect(page.getByRole("button", { name: /level check/i })).toBeVisible();
  await page.getByRole("link", { name: "Notebook" }).click();
  await expect(page.getByRole("heading", { name: "Mistake notebook" })).toBeVisible();

  expect((await asUser(auth, "GET", `/api/sessions/${id}`)).status).toBe(404);
  await page.goto(`${WEB_URL}/sessions/${id}`);
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});
