import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createDb, runMigrations } from "../src/db/client.js";
import type { AuthProvider } from "../src/lib/auth.js";
import { RATE_LIMITS, RateLimiter } from "../src/lib/rateLimit.js";
import { MemoryRecordingFiles } from "../src/modules/recordings/files.js";
import { InMemorySessionStore, PostgresSessionStore } from "../src/modules/sessions/store.js";

const auth: AuthProvider = {
  middleware: (_req, _res, next) => next(),
  userIdFrom: (req) => req.header("x-test-user") ?? null,
};
const AGENT = { "x-agent-key": "test-agent-key" };
const asUser = () => ({ "x-test-user": `user_${randomUUID()}` });
const once = { max: 1, windowMs: 60_000 };
const hint = { starter: "I work on", ideas: [], phrases: [], tip: "" };

const pg = process.env.TEST_DATABASE_URL ? createDb(process.env.TEST_DATABASE_URL) : null;
beforeAll(async () => {
  if (pg) await runMigrations(pg.db);
});
afterAll(async () => {
  await pg?.pool.end();
});

describe.each(pg ? ["memory", "postgres"] : ["memory"])("API hardening (%s)", (mode) => {
  const makeApp = (deps: Parameters<typeof createApp>[0] = {}) =>
    createApp({
      auth,
      store: mode === "postgres" ? new PostgresSessionStore(pg!.db) : new InMemorySessionStore(),
      coach: null,
      hints: null,
      recordings: new MemoryRecordingFiles(),
      ...deps,
    });
  const createCall = async (app: ReturnType<typeof makeApp>, user: object) =>
    (await request(app).post("/api/sessions").set(user).send({ scenarioId: "viva" }).expect(201)).body.session.id as string;

  describe("validation", () => {
    const app = makeApp();
    const user = asUser();

    it.each([
      ["get", ""], ["delete", ""], ["get", "/problem"], ["put", "/code"], ["get", "/transcript"], ["post", "/end"],
      ["post", "/token"], ["post", "/hint"], ["post", "/transcript"], ["post", "/complete"], ["post", "/analyse"],
      ["put", "/recording"], ["get", "/recording"], ["get", "/replay"], ["get", "/report"],
    ] as const)("rejects a bad session id on %s %s", async (method, suffix) => {
      const res = await request(app)[method](`/api/sessions/not-a-uuid${suffix}`).set(user);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("validation_error");
    });

    it("rejects bad agent and scenario input", async () => {
      await request(app).get("/api/agent/sessions/nope").set(AGENT).expect(400);
      await request(app).post("/api/agent/sessions/nope/start").set(AGENT).expect(400);
      await request(app).get("/api/agent/mentor/history").set(AGENT).expect(400);
      await request(app).get("/api/agent/mentor/history?userId=a&userId=b").set(AGENT).expect(400);
      await request(app).get("/api/scenarios/Bad_Id").expect(400);
      await request(app).get("/api/scenarios/unknown").expect(404);
    });

    it("asks for sign-in before checking the id", async () => {
      await request(app).get("/api/sessions/not-a-uuid").expect(401);
    });

    it("bounds transcript times and word length", async () => {
      const path = `/api/sessions/${await createCall(app, user)}/transcript`;
      const send = (over: object) =>
        request(app).post(path).set(user).send({ segments: [{ speaker: "user", text: "Hi", start: 0, end: 1, ...over }] });
      await send({ end: 1e9 }).expect(400);
      await send({ words: [{ word: "x".repeat(201), start: 0, end: 1 }] }).expect(400);
      await send({}).expect(202);
    });

    it("keeps the end of a long answer when asking for a hint", async () => {
      const ask = vi.fn(async (_req: { said?: string }) => hint);
      const client = makeApp({ hints: { hint: ask } });
      const path = `/api/sessions/${await createCall(client, user)}/hint`;
      await request(client).post(path).set(user).send({ question: "Why?", said: `${"a".repeat(3000)}end` }).expect(200);
      expect(ask.mock.calls[0]![0].said).toHaveLength(1000);
      expect(ask.mock.calls[0]![0].said).toMatch(/end$/);
      await request(client).post(path).set(user).send({ question: "Why?", said: "a".repeat(10_001) }).expect(400);
    });
  });

  describe("error format", () => {
    const app = makeApp();
    const user = asUser();

    it("reports validation problems by field only", async () => {
      const res = await request(app).post("/api/sessions").set(user).send({ scenarioId: "karaoke" }).expect(400);
      expect(res.body).toEqual({
        error: { code: "validation_error", message: "Invalid request", issues: [{ path: ["scenarioId"], message: expect.any(String) }] },
      });
    });

    it("covers unknown routes, invalid JSON, bad URLs and encodings", async () => {
      const missing = await request(app).get("/api/nothing").expect(404);
      expect(missing.body).toEqual({ error: { code: "route_not_found", message: "No route for GET /api/nothing" } });

      const json = await request(app).post("/api/sessions").set(user).type("json").send('{"scenarioId": secret').expect(400);
      expect(json.body).toEqual({ error: { code: "invalid_json", message: "The request body is not valid JSON" } });

      const url = await request(app).get("/api/scenarios/%E0%A4%A").expect(400);
      expect(url.body).toEqual({ error: { code: "bad_request", message: "The request URL is not valid" } });

      const encoding = await request(app).post("/api/sessions").set(user).set("content-encoding", "nope").send({ scenarioId: "viva" }).expect(415);
      expect(encoding.body.error.code).toBe("unsupported_encoding");
    });

    it("limits small bodies to 32 KB and transcripts and code to 1 MB", async () => {
      const tooLarge = { error: { code: "body_too_large", message: "The request body is too large" } };
      const id = await createCall(app, user);
      const big = await request(app).post("/api/sessions").set(user).send({ scenarioId: "viva", pad: "x".repeat(40_000) }).expect(413);
      expect(big.body).toEqual(tooLarge);
      const segments = Array.from({ length: 20 }, (_, i) => ({ speaker: "user", text: "x".repeat(4000), start: i, end: i + 1 }));
      await request(app).post(`/api/sessions/${id}/transcript`).set(AGENT).send({ segments }).expect(202);
      const huge = await request(app).put(`/api/sessions/${id}/code`).set(user).send({ code: "x".repeat(1_100_000), run: null }).expect(413);
      expect(huge.body).toEqual(tooLarge);
    });

    it("hides the cause of unexpected errors", async () => {
      const store = new InMemorySessionStore();
      store.listByUser = async () => {
        throw Object.assign(new Error("password=hunter2 at db.internal"), { status: 418, type: "toString" });
      };
      const res = await request(makeApp({ store })).get("/api/sessions").set(user).expect(500);
      expect(res.body).toEqual({ error: { code: "internal_error", message: "Something went wrong" } });
    });

    it("does not name server settings when voice is off", async () => {
      const res = await request(app).post("/api/mentor/token").set(user).send({}).expect(503);
      expect(res.body.error).toEqual({ code: "voice_not_configured", message: "Voice calls are unavailable right now" });
    });
  });

  describe("rate limits", () => {
    it.each([
      ["createSession", () => "/api/sessions"],
      ["mentorToken", () => "/api/mentor/token"],
      ["sessionToken", (id: string) => `/api/sessions/${id}/token`],
      ["hint", (id: string) => `/api/sessions/${id}/hint`],
      ["complete", (id: string) => `/api/sessions/${id}/complete`],
      ["analyse", (id: string) => `/api/sessions/${id}/analyse`],
    ] as const)("limits %s for each user separately", async (name, path) => {
      const app = makeApp({ limits: { [name]: once } });
      const [alice, bob] = [asUser(), asUser()];
      const url = path(randomUUID());
      expect((await request(app).post(url).set(alice).send({})).status).not.toBe(429);
      const blocked = await request(app).post(url).set(alice).send({}).expect(429);
      expect(blocked.body.error).toEqual({ code: "rate_limited", message: expect.stringMatching(/^Too many requests\. Try again in /) });
      expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
      expect(Number(blocked.headers["retry-after"])).toBeLessThanOrEqual(60);
      expect(blocked.headers["access-control-expose-headers"]).toContain("Retry-After");
      expect((await request(app).post(url).set(bob).send({})).status).not.toBe(429);
    });

    it("never limits the voice agent, but a wrong key gets no exemption", async () => {
      const app = makeApp({ limits: { complete: once } });
      const user = asUser();
      const url = `/api/sessions/${await createCall(app, user)}/complete`;
      for (let i = 0; i < 5; i++) await request(app).post(url).set(AGENT).expect(422);
      await request(app).post(url).set(user).expect(422);
      await request(app).post(url).set(user).set("x-agent-key", "wrong").expect(429);
      await request(app).post(url).set(AGENT).expect(422);
    });

    it("applies the default limit", async () => {
      const app = makeApp();
      const user = asUser();
      const url = `/api/sessions/${randomUUID()}/analyse`;
      for (let i = 0; i < RATE_LIMITS.analyse.max; i++) await request(app).post(url).set(user).expect(404);
      await request(app).post(url).set(user).expect(429);
    });
  });
});

describe("RateLimiter", () => {
  it("frees a slot when the oldest request leaves the window", () => {
    const limiter = new RateLimiter({ max: 2, windowMs: 10_000 });
    expect(limiter.take("a", 0)).toBe(0);
    expect(limiter.take("a", 4000)).toBe(0);
    expect(limiter.take("a", 5000)).toBe(5);
    expect(limiter.take("a", 9999)).toBe(1);
    expect(limiter.take("a", 10_000)).toBe(0);
    expect(limiter.take("a", 10_001)).toBe(4);
  });

  it("forgets users who stopped sending requests", () => {
    const limiter = new RateLimiter({ max: 2, windowMs: 1000 });
    for (let i = 0; i < 50; i++) limiter.take(`user-${i}`, 0);
    limiter.take("late", 5000);
    expect(limiter.size).toBe(1);
  });
});
