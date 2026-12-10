import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { sql } from "drizzle-orm";
import { createApp } from "../src/app.js";
import type { AuthProvider } from "../src/lib/auth.js";
import { createDb, runMigrations } from "../src/db/client.js";
import { InMemorySessionStore, PostgresSessionStore, type SessionStore } from "../src/modules/sessions/store.js";
import { BackgroundJobs } from "../src/lib/jobs.js";
import type { LanguageCoach } from "../src/modules/coach/language.js";
import type { LanguageAnalysis } from "../src/modules/analysis/types.js";

const sampleAnalysis: LanguageAnalysis = {
  level: "B1",
  summary: "You answered every question. Work on present perfect for time periods.",
  grammarScore: 60,
  structureScore: 70,
  structureFeedback: "Start with a one-line answer, then give one example.",
  corrections: [{ original: "I am working here since 2 years", corrected: "I have been working here for 2 years", explanation: "Use present perfect continuous for something that started in the past and continues now.", type: "tense" }],
  betterAnswers: [{ question: "Tell me about yourself.", original: "I am frontend developer.", improved: "I'm a frontend developer with two years of experience building React apps.", why: "It adds an article and one concrete detail." }],
  wordUpgrades: [{ original: "very good", better: "excellent", example: "The team did an excellent job." }],
};

/** A language coach whose answer the test controls. */
function fakeCoach() {
  const coach = { calls: 0, fail: false, analyse: async () => {
    coach.calls++;
    if (coach.fail) throw new Error("model down");
    return sampleAnalysis;
  } };
  return coach as LanguageCoach & { calls: number; fail: boolean };
}

// Stand-in for Clerk: the "x-test-user" header says who is signed in.
const fakeAuth: AuthProvider = {
  middleware: (_req, _res, next) => next(),
  userIdFrom: (req) => req.header("x-test-user") ?? null,
};
const AS = { "x-test-user": "user_alice" };

// Postgres tests need a throwaway database; they are skipped if TEST_DATABASE_URL is empty.
const pgUrl = process.env.TEST_DATABASE_URL ?? "";
const pg = pgUrl ? createDb(pgUrl) : null;

beforeAll(async () => {
  if (!pg) return;
  await runMigrations(pg.db);
  await pg.db.execute(sql`TRUNCATE sessions CASCADE`);
});
afterAll(async () => {
  await pg?.pool.end();
});

const stores: [string, () => SessionStore][] = [["memory", () => new InMemorySessionStore()]];
if (pg) stores.push(["postgres", () => new PostgresSessionStore(pg.db)]);

describe.each(stores)("API (%s store)", (_name, makeStore) => {
  const store = makeStore();
  const app = createApp({ auth: fakeAuth, store, coach: null });

  it("health check", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("lists scenarios without the internal agent prompt", async () => {
    const res = await request(app).get("/api/scenarios");
    expect(res.body.scenarios).toHaveLength(3);
    expect(res.body.scenarios[0].agentPrompt).toBeUndefined();
  });

  it("validates session input", async () => {
    const res = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "nope" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("runs a full session: create, transcript, complete, report", async () => {
    const created = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "job-interview", targetRole: "Frontend Developer" });
    expect(created.status).toBe(201);
    const id = created.body.session.id;

    expect((await request(app).post(`/api/sessions/${id}/complete`).set(AS)).status).toBe(422);

    const t = await request(app).post(`/api/sessions/${id}/transcript`).set(AS).send({
      segments: [
        { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 2 },
        { speaker: "user", text: "Um, I am a frontend developer with two years of experience.", start: 2.5, end: 7 },
      ],
    });
    expect(t.status).toBe(202);

    const done = await request(app).post(`/api/sessions/${id}/complete`).set(AS);
    expect(done.status).toBe(200);
    expect(done.body.report.metrics.fillers.total).toBe(1);

    const report = await request(app).get(`/api/sessions/${id}/report`).set(AS);
    expect(report.body.report.scores.overall).toBeTypeOf("number");

    const session = await request(app).get(`/api/sessions/${id}`).set(AS);
    expect(session.body.session.status).toBe("completed");

    expect((await request(app).post(`/api/sessions/${id}/transcript`).set(AS).send({ segments: [{ speaker: "user", text: "x", start: 0, end: 1 }] })).status).toBe(409);
  });

  it("returns 503 for a voice token when the voice service is not set up", async () => {
    const created = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    const res = await request(app).post(`/api/sessions/${created.body.session.id}/token`).set(AS).send({});
    expect(res.status).toBe(503);
  });

  it("returns 404 for unknown sessions and routes", async () => {
    expect((await request(app).get("/api/sessions/missing").set(AS)).status).toBe(404);
    expect((await request(app).get("/api/nothing")).status).toBe(404);
  });

  it("rejects requests without a signed-in user", async () => {
    const res = await request(app).post("/api/sessions").send({ scenarioId: "viva" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("unauthenticated");
  });

  it("hides one user's sessions from another", async () => {
    const created = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    const id = created.body.session.id;
    const bob = { "x-test-user": "user_bob" };
    expect((await request(app).get(`/api/sessions/${id}`).set(bob)).status).toBe(404);
    const list = await request(app).get("/api/sessions").set(bob);
    expect(list.body.sessions).toHaveLength(0);
  });

  it("lets the voice agent post transcripts with its key, and rejects a wrong key", async () => {
    const created = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    const id = created.body.session.id;
    const seg = { segments: [{ speaker: "user", text: "Hello", start: 0, end: 1 }] };
    expect((await request(app).post(`/api/sessions/${id}/transcript`).set("x-agent-key", "test-agent-key").send(seg)).status).toBe(202);
    expect((await request(app).post(`/api/sessions/${id}/transcript`).set("x-agent-key", "wrong").send(seg)).status).toBe(401);
  });

  it("gives the agent its role-play brief only with the agent key", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "client-call", targetRole: "Backend Developer", level: "mid" });
    const id = body.session.id;
    expect((await request(app).get(`/api/agent/sessions/${id}`).set(AS)).status).toBe(401);
    const res = await request(app).get(`/api/agent/sessions/${id}`).set("x-agent-key", "test-agent-key");
    expect(res.status).toBe(200);
    expect(res.body.instructions).toContain("mid Backend Developer");
    expect(res.body.instructions).not.toContain("{");
    expect(res.body.openingLine).toBeTruthy();
  });

  it("keeps transcript order and returns it", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    const id = body.session.id;
    for (const text of ["one", "two", "three"]) {
      await request(app).post(`/api/sessions/${id}/transcript`).set(AS).send({ segments: [{ speaker: "user", text, start: 0, end: 1 }] });
    }
    const res = await request(app).get(`/api/sessions/${id}/transcript`).set(AS);
    expect(res.body.transcript.map((s: { text: string }) => s.text)).toEqual(["one", "two", "three"]);
    expect((await request(app).get(`/api/sessions/${id}`).set(AS)).body.session.transcriptSegments).toBe(3);
  });

  it("completing twice returns the same report", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    const id = body.session.id;
    await request(app).post(`/api/sessions/${id}/transcript`).set(AS).send({ segments: [{ speaker: "user", text: "I think so.", start: 0, end: 2 }] });
    const [a, b] = await Promise.all([
      request(app).post(`/api/sessions/${id}/complete`).set(AS),
      request(app).post(`/api/sessions/${id}/complete`).set(AS),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.report.scores.overall).toBe(b.body.report.scores.overall);
  });
});

describe.each(stores)("Language coach (%s store)", (_name, makeStore) => {
  const LONG_ANSWER = "Um, I am working here since 2 years as a frontend developer and I am doing very good work with the React team every day.";

  async function finishedCall(app: ReturnType<typeof createApp>, answer = LONG_ANSWER) {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "job-interview" });
    const id = body.session.id as string;
    await request(app).post(`/api/sessions/${id}/transcript`).set(AS).send({
      segments: [
        { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 2 },
        { speaker: "user", text: answer, start: 2.5, end: 12 },
      ],
    });
    const done = await request(app).post(`/api/sessions/${id}/complete`).set(AS);
    return { id, done };
  }

  it("returns the speech report at once, then adds grammar feedback in the background", async () => {
    const coach = fakeCoach();
    const jobs = new BackgroundJobs();
    const app = createApp({ auth: fakeAuth, store: makeStore(), coach, jobs });
    const { id, done } = await finishedCall(app);
    expect(done.body.report.language.status).toBe("pending");
    const speechOnlyOverall = done.body.report.scores.overall;

    await jobs.idle();
    const { body } = await request(app).get(`/api/sessions/${id}/report`).set(AS);
    expect(body.report.language.status).toBe("ready");
    expect(body.report.language.level).toBe("B1");
    expect(body.report.language.corrections[0].corrected).toBe("I have been working here for 2 years");
    expect(body.report.scores.grammar).toBe(60);
    expect(body.report.scores.structure).toBe(70);
    expect(body.report.scores.overall).not.toBe(speechOnlyOverall);
    expect(body.report.practiseNext[0]).toContain("I have been working here for 2 years");
    expect(coach.calls).toBe(1);
  });

  it("marks a failed analysis and lets the user retry it", async () => {
    const coach = fakeCoach();
    coach.fail = true;
    const jobs = new BackgroundJobs();
    const app = createApp({ auth: fakeAuth, store: makeStore(), coach, jobs });
    const { id } = await finishedCall(app);
    await jobs.idle();
    expect((await request(app).get(`/api/sessions/${id}/report`).set(AS)).body.report.language.status).toBe("failed");

    coach.fail = false;
    const retry = await request(app).post(`/api/sessions/${id}/analyse`).set(AS);
    expect(retry.status).toBe(202);
    await jobs.idle();
    expect((await request(app).get(`/api/sessions/${id}/report`).set(AS)).body.report.language.status).toBe("ready");

    // A finished analysis is not run again.
    await request(app).post(`/api/sessions/${id}/analyse`).set(AS);
    await jobs.idle();
    expect(coach.calls).toBe(2);
  });

  it("skips the analysis when the learner said too little", async () => {
    const coach = fakeCoach();
    const app = createApp({ auth: fakeAuth, store: makeStore(), coach, jobs: new BackgroundJobs() });
    const { done } = await finishedCall(app, "Yes, sure.");
    expect(done.body.report.language.status).toBe("skipped");
    expect(coach.calls).toBe(0);
  });

  it("has no language section when no coach is configured", async () => {
    const app = createApp({ auth: fakeAuth, store: makeStore(), coach: null });
    const { done } = await finishedCall(app);
    expect(done.body.report.language).toBeNull();
    expect(done.body.report.scores.grammar).toBeNull();
  });
});

describe.runIf(pg)("Postgres persistence", () => {
  it("keeps sessions after the app restarts", async () => {
    const first = createApp({ auth: fakeAuth, store: new PostgresSessionStore(pg!.db), coach: null });
    const { body } = await request(first).post("/api/sessions").set({ "x-test-user": "user_carol" }).send({ scenarioId: "viva" });
    const second = createApp({ auth: fakeAuth, store: new PostgresSessionStore(pg!.db), coach: null });
    const res = await request(second).get(`/api/sessions/${body.session.id}`).set({ "x-test-user": "user_carol" });
    expect(res.status).toBe(200);
    expect(res.body.session.scenarioId).toBe("viva");
  });
});
