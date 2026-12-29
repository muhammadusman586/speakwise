import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { pino } from "pino";
import request from "supertest";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { BackgroundJobs } from "../src/lib/jobs.js";
import { logger, loggerOptions, safeError } from "../src/lib/logger.js";
import { LlmHintCoach } from "../src/modules/coach/hint.js";
import { LlmLanguageCoach } from "../src/modules/coach/language.js";
import { LiveKitInferenceLlm } from "../src/modules/coach/llm.js";

const words = "my private answer about the work I did last week with my team";
const messages = [{ role: "user" as const, content: words }];
let reply: (res: ServerResponse, input: string) => void;
let llm: LiveKitInferenceLlm;
const server = createServer(async (req, res) => {
  let data = "";
  for await (const chunk of req) data += chunk;
  reply(res, JSON.parse(data).messages.at(-1).content);
});

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  llm = new LiveKitInferenceLlm({ apiKey: "test", apiSecret: "test", model: "test", baseUrl });
});
afterEach(() => vi.restoreAllMocks());
afterAll(
  () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
);

it("logs only the status and identifier when hints and analysis exhaust their retries", async () => {
  const inputs: string[] = [];
  reply = (res, input) => {
    inputs.push(input);
    res.writeHead(429).end(JSON.stringify({ error: { message: input, code: "rate_limit_exceeded", type: "other" } }));
  };
  const lines: string[] = [];
  const log = pino({ ...loggerOptions, level: "warn" }, { write: (line) => void lines.push(line) });
  vi.spyOn(logger, "warn").mockImplementation(log.warn.bind(log));
  const jobs = new BackgroundJobs();
  const client = request(
    createApp({
      auth: { middleware: (_req, _res, next) => next(), userIdFrom: () => "learner" },
      coach: new LlmLanguageCoach(llm),
      hints: new LlmHintCoach(llm),
      jobs,
    }),
  );
  const { body } = await client.post("/api/sessions").send({ scenarioId: "job-interview" }).expect(201);
  const path = `/api/sessions/${body.session.id}`;
  await client.post(`${path}/hint`).send({ question: "Why?", said: words }).expect(502);
  expect(inputs).toHaveLength(2);
  await client
    .post(`${path}/transcript`)
    .send({ segments: [{ speaker: "user", text: words, start: 0, end: 12 }] })
    .expect(202);
  await client.post(`${path}/complete`).expect(200);
  await jobs.idle();
  expect(inputs).toHaveLength(4);
  for (const input of inputs) expect(input).toContain(words);
  expect(lines.join()).not.toContain("private answer");
  const errors = lines.map((line) => JSON.parse(line));
  expect(errors.map((entry) => entry.msg)).toEqual(["hint failed", "language analysis failed"]);
  for (const { err } of errors) expect(err.message).toBe("Language model request failed (429) rate_limit_exceeded");
});

async function failure(timeoutMs?: number) {
  const err = await llm.completeJson(messages, { timeoutMs }).catch((error: unknown) => error);
  expect(err).toBeInstanceOf(Error);
  expect(JSON.stringify(safeError(err))).not.toContain("private answer");
  return (err as Error).message;
}

it.each([
  [words, "invalid_request_error", " invalid_request_error"],
  [null, "bad.type", ""],
  ["a".repeat(65), null, ""],
  ["rate_limit\nprivate", { message: words }, ""],
  [123, words, ""],
] as const)("filters code %j and type %j", async (code, type, suffix) => {
  reply = (res, input) => res.writeHead(400).end(JSON.stringify({ error: { code, type, message: input } }));
  expect(await failure()).toBe(`Language model request failed (400)${suffix}`);
});

it.each([502, 200])("omits a non-JSON reply with status %i", async (status) => {
  reply = (res, input) => res.writeHead(status).end(input);
  expect(await failure()).toContain(`(${status})`);
});

it("drops transport errors and their nested causes", async () => {
  const cause = Object.assign(new Error(words), { code: words });
  vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("fetch failed", { cause }));
  expect(await failure()).toBe("Language model request failed");
});

it("reports a timeout without forwarding the underlying error", async () => {
  reply = () => undefined;
  expect(await failure(100)).toBe("Language model request timed out");
});

it("keeps the HTTP status when the error body stalls", async () => {
  reply = (res, input) => res.writeHead(503).write(input);
  expect(await failure(500)).toBe("Language model request timed out (503)");
});

it("returns a valid answer unchanged", async () => {
  reply = (res) => res.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }));
  expect(await llm.completeJson(messages)).toBe('{"ok":true}');
});
