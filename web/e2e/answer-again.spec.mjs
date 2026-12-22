import { expect, test } from "@playwright/test";
import { build } from "esbuild";
import { WEB_URL } from "./env.mjs";

const question = "What did you build?";
let bundle;

test.beforeAll(async () => {
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: `
        import { createRoot } from "react-dom/client";
        import { Fix } from "./src/components/learn/learn-sections";
        const fix = { kind: "grammar", original: "I build it yesterday.", corrected: "I built it yesterday.", reason: "Use the past tense." };
        createRoot(document.getElementById("app")).render(<Fix first fix={fix} prompt={${JSON.stringify(question)}} />);
      `,
    },
    bundle: true, write: false, jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  bundle = result.outputFiles[0].text;
});

test.beforeEach(async ({ page }) => {
  await page.route(WEB_URL, route => route.fulfill({ contentType: "text/html", body: '<div id="app"></div>' }));
  await page.goto(WEB_URL);
  await page.addScriptTag({ content: bundle });
});

test("one local recording plays back and is released on close", async ({ page }) => {
  const requests = [];
  page.on("request", request => {
    if (request.url().startsWith("http")) requests.push(request.url());
  });
  await page.evaluate(() => {
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = url => {
      revoke(url);
      window.revoked = url;
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      window.toneContext = context;
      const tone = context.createOscillator();
      const output = context.createMediaStreamDestination();
      tone.connect(output);
      tone.start();
      window.track = output.stream.getAudioTracks()[0];
      return output.stream;
    };
  });
  await page.getByRole("button", { name: "Answer again" }).click();
  const dialog = page.getByRole("dialog", { name: question });
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText("I built it yesterday.");
  await dialog.getByText("Record answer").click();
  await expect(dialog.getByText("Recording…")).toBeVisible();
  await page.waitForFunction(() => window.track?.readyState === "live" && window.toneContext.currentTime > 0.5);
  await dialog.getByText("Stop recording").click();
  const audio = dialog.locator("audio");
  await expect(audio).toHaveAttribute("src", /^blob:/);
  await expect(dialog.getByText("Record answer")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.track.readyState)).toBe("ended");
  await audio.evaluate(async el => {
    await el.play();
    if (el.paused) throw new Error("Retry playback did not start");
  });
  const url = await audio.getAttribute("src");
  await dialog.getByText("Back to fix").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("I built it yesterday.")).toBeVisible();
  await page.waitForFunction(src => window.revoked === src, url, { timeout: 3000 });
  expect(await page.evaluate(src => fetch(src, { cache: "no-store" }).then(() => true, () => false), url)).toBe(false);
  expect(requests).toEqual([]);
});

test("microphone denial keeps the report available", async ({ page }) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Denied", "NotAllowedError"); };
  });
  await page.getByText("Answer again").click();
  await page.getByText("Record answer").click();
  await expect(page.getByRole("alert")).toContainText("Allow microphone access");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Answer again")).toBeFocused();
});

test("closing while permission is pending releases a late microphone stream", async ({ page }) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
      window.allow = () => {
        const stream = new AudioContext().createMediaStreamDestination().stream;
        window.track = stream.getAudioTracks()[0];
        resolve(stream);
      };
    });
  });
  await page.getByText("Answer again").click();
  await page.getByText("Record answer").click();
  await page.getByText("Back to fix").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => window.allow());
  await expect.poll(() => page.evaluate(() => window.track.readyState)).toBe("ended");
});

test("closing the retry during recording turns off the microphone", async ({ page }) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = new AudioContext().createMediaStreamDestination().stream;
      window.track = stream.getAudioTracks()[0];
      return stream;
    };
  });
  await page.getByText("Answer again").click();
  await page.getByText("Record answer").click();
  await expect(page.getByText("Recording…")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.track.readyState)).toBe("ended");
});
