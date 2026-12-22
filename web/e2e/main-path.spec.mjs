import { expect, test } from "@playwright/test";
import { API_URL, WEB_URL } from "./env.mjs";
import { callFixture } from "./call-fixture.mjs";
import { asAgent, asUser, clerkToken, scenarioFor, signIn } from "./helpers.mjs";

const answer = "Um, I am a software engineer and I basically build web applications for small companies every day.";

test("sign in, practise a simulated call, read the report and delete the call", async ({ page, context }) => {
  await signIn(page);
  const auth = await context.newPage();
  await auth.goto(`${WEB_URL}/dashboard`);
  await auth.waitForFunction(() => window.Clerk?.session);
  await page.exposeFunction("__e2eToken", () => clerkToken(auth));

  await page.goto(`${WEB_URL}/dashboard/practice`);
  await page.getByRole("heading", { name: "Choose a scenario" }).waitFor();
  await page.getByRole("button", { name: /^Start/ }).first().click();
  await page.waitForURL(/\/practice\/[0-9a-f-]{36}$/);
  const url = page.url();
  const id = url.split("/").pop();

  await expect(page.getByRole("heading", { name: "Job interview" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start the call" })).toBeInViewport();

  await page.addInitScript(() => { window.__simulateRoom = true; });
  await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: '<div id="app"></div>' }));
  await page.goto(url);
  await page.addScriptTag({
    content: await callFixture({ apiUrl: API_URL, sessionId: id, scenario: await scenarioFor("job-interview"), authenticated: true }),
  });
  await page.getByRole("button", { name: "Start the call" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-joined", "true");
  await expect(page.getByRole("button", { name: "End call" })).toBeVisible();

  expect((await asAgent("POST", `/api/agent/sessions/${id}/start`)).status).toBe(200);
  const spoken = await asAgent("POST", `/api/sessions/${id}/transcript`, {
    segments: [
      { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 3 },
      { speaker: "user", text: answer, start: 4, end: 14 },
    ],
  });
  expect(spoken.status).toBe(202);

  await page.unroute(url);
  await page.getByRole("button", { name: "End call" }).click();
  await page.waitForURL(`${WEB_URL}/sessions/${id}`);
  expect((await asAgent("POST", `/api/sessions/${id}/complete`)).status).toBe(200);

  await expect(page.getByText("Call report")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("overall score")).toBeVisible();
  await expect(page.getByText("Filler words", { exact: true })).toBeVisible();
  await expect(page.getByText("Replace \"um\"")).toBeVisible();
  await expect(page.getByText("Words per minute", { exact: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBe(0);

  await page.getByRole("button", { name: "Delete call" }).first().click();
  await expect(page.getByText("Delete this call?")).toBeVisible();
  await page.getByRole("button", { name: "Delete call" }).last().click();
  await page.waitForURL(`${WEB_URL}/dashboard/history`);
  await expect(page.locator(`a[href="/sessions/${id}"]`)).toHaveCount(0);

  expect((await asUser(auth, "GET", `/api/sessions/${id}`)).status).toBe(404);
  await page.goto(`${WEB_URL}/sessions/${id}`);
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});
