import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { sql } from "drizzle-orm";
import { createApp } from "../src/app.js";
import type { AuthProvider } from "../src/lib/auth.js";
import { createDb, runMigrations } from "../src/db/client.js";
import { InMemorySessionStore, PostgresSessionStore, type SessionStore } from "../src/modules/sessions/store.js";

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
  const app = createApp({ auth: fakeAuth, store });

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

describe.runIf(pg)("Postgres persistence", () => {
  it("keeps sessions after the app restarts", async () => {
    const first = createApp({ auth: fakeAuth, store: new PostgresSessionStore(pg!.db) });
    const { body } = await request(first).post("/api/sessions").set({ "x-test-user": "user_carol" }).send({ scenarioId: "viva" });
    const second = createApp({ auth: fakeAuth, store: new PostgresSessionStore(pg!.db) });
    const res = await request(second).get(`/api/sessions/${body.session.id}`).set({ "x-test-user": "user_carol" });
    expect(res.status).toBe(200);
    expect(res.body.session.scenarioId).toBe("viva");
  });
});
