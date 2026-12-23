import { expect, it, vi } from "vitest";
import { speakwiseApi } from "../src/api.js";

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
