import { afterEach, describe, expect, it, vi } from "vitest";
import { speakwiseApi, sessionWrites } from "../src/api.js";

vi.mock("../src/config.js", () => ({ config: { API_URL: "http://localhost" } }));

it("uploads the call clock origin alongside relative speech offsets", async () => {
  const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
  try {
    const segments = [{ speaker: "user" as const, text: "Hello", start: 1.25, end: 2 }];
    await speakwiseApi.appendTranscript("example", segments, 1000000);
    expect(JSON.parse(String(send.mock.calls[0]?.[1]?.body))).toEqual({ segments, callStartMs: 1000000 });
  } finally {
    send.mockRestore();
  }
});

it("reads the call status from the agent endpoint", async () => {
  const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ status: "ending" }));
  try {
    expect(await speakwiseApi.status("example")).toEqual({ status: "ending" });
    expect(String(send.mock.calls[0]?.[0])).toBe("http://localhost/api/agent/sessions/example/status");
  } finally {
    send.mockRestore();
  }
});

it("names the failed request by the id it sent, without the learner's id", async () => {
  const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ error: { code: "internal_error" } }, { status: 500 }));
  try {
    const error = await speakwiseApi.mentorHistory("user_private").catch((err: Error) => err);
    const id = (send.mock.calls[0]?.[1]?.headers as Record<string, string>)["x-request-id"];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(String(error)).toContain(`(request ${id})`);
    expect(String(error)).not.toContain("user_private");
  } finally {
    send.mockRestore();
  }
});

describe("session writes", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("uses the brief count to make a timed out append safe to repeat", async () => {
    vi.useFakeTimers();
    const send = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ sessionId: "example", transcriptSegments: 7 }))
      .mockImplementationOnce(
        (_, init) =>
          new Promise((_, reject) => {
            init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
          }),
      )
      .mockResolvedValueOnce(Response.json({ transcriptSegments: 8, appended: false }));
    const brief = await speakwiseApi.brief("example");
    const { uploader } = sessionWrites(brief.sessionId, 1000000, brief.transcriptSegments, vi.fn());
    uploader.push({ speaker: "user", text: "Yes.", start: 1, end: 2 });
    await vi.runAllTimersAsync();
    await uploader.flush();
    expect(uploader.sent).toBe(1);
    expect(send).toHaveBeenCalledTimes(3);
    const bodies = send.mock.calls.slice(1).map(([, init]) => JSON.parse(String(init?.body)));
    expect(bodies[0]).toMatchObject({ expectedCount: 7, callStartMs: 1000000 });
    expect(bodies[1]).toEqual(bodies[0]);
  });

  it.each([200, 503])("retries end and complete separately when end finally returns %i", async (endStatus) => {
    vi.useFakeTimers();
    const statuses = [503, 429, endStatus, 500, 200];
    const send = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({}, { status: statuses.shift() }));
    const warn = vi.fn();
    const { finish } = sessionWrites("example", 0, undefined, warn);
    const done = finish();
    await vi.runAllTimersAsync();
    expect(await done).toBe(true);
    expect(send.mock.calls.map(([url]) => String(url).split("/").at(-1))).toEqual(["end", "end", "end", "complete", "complete"]);
    expect(warn.mock.calls).toEqual(endStatus === 200 ? [] : [["end", 503]]);
  });

  it("bounds the whole backlog and still gives end and complete time when every request hangs", async () => {
    vi.useFakeTimers();
    const send = vi.spyOn(globalThis, "fetch").mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
        }),
    );
    const warn = vi.fn();
    const { uploader, finish } = sessionWrites("example", 0, 0, warn);
    for (let i = 0; i < 20; i++) uploader.push({ speaker: "user", text: "Private", start: i, end: i + 1 });
    await vi.advanceTimersByTimeAsync(100);
    const start = Date.now();
    const done = finish();
    await vi.runAllTimersAsync();
    expect(await done).toBe(false);
    expect(Date.now() - start).toBeLessThanOrEqual(12_000);
    expect(uploader.failed).toBe(20);
    expect(send.mock.calls.map(([url]) => String(url).split("/").at(-1))).toEqual(["transcript", "transcript", "end", "end", "complete", "complete"]);
    expect(warn.mock.calls.slice(-2)).toEqual([
      ["end", undefined],
      ["complete", undefined],
    ]);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("Private");
  });

  it("interrupts backoff at the drain deadline and stops on permanent shutdown errors", async () => {
    vi.useFakeTimers();
    const send = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url) => Response.json({}, { status: String(url).endsWith("/transcript") ? 503 : 409 }));
    const warn = vi.fn();
    const { uploader, finish } = sessionWrites("example", 0, 0, warn);
    uploader.push({ speaker: "user", text: "Yes.", start: 0, end: 1 });
    const start = Date.now();
    const done = finish();
    await vi.runAllTimersAsync();
    expect(await done).toBe(false);
    expect(Date.now() - start).toBe(6000);
    expect(warn.mock.calls).toEqual([
      ["transcript", undefined],
      ["end", 409],
      ["complete", 409],
    ]);
    expect(send.mock.calls.filter(([url]) => !String(url).endsWith("/transcript"))).toHaveLength(2);
  });
});
