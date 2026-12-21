import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createDb, runMigrations } from "../src/db/client.js";
import { applyLanguage, buildReport } from "../src/modules/analysis/metrics.js";
import type { Report } from "../src/modules/analysis/types.js";
import { PostgresNotebookStore } from "../src/modules/notebook/store.js";
import { InMemorySessionStore, PostgresSessionStore } from "../src/modules/sessions/store.js";

const pg = process.env.TEST_DATABASE_URL ? createDb(process.env.TEST_DATABASE_URL) : null;
beforeAll(async () => {
  if (pg) await runMigrations(pg.db);
});
afterEach(() => { vi.useRealTimers(); });
afterAll(async () => { await pg?.pool.end(); });

function report(original: string, corrected: string) {
  const fix = { type: "tense" as const, original, corrected, explanation: "Use the past tense." };
  return applyLanguage(buildReport([]), {
    level: "B1", summary: "Good", grammarScore: 70, structureScore: 80, structureFeedback: "Good",
    corrections: [fix, fix], betterAnswers: [],
    wordUpgrades: [{ original: "very good", better: "Excellent", example: "An excellent result." }],
  });
}

describe.each(pg ? ["memory", "postgres"] : ["memory"])("Notebook (%s)", (mode) => {
  const db = mode === "postgres" ? pg!.db : null;
  const store = db ? new PostgresSessionStore(db) : new InMemorySessionStore();
  const makeApp = () => createApp({
    auth: { middleware: (_req, _res, next) => next(), userIdFrom: (req) => req.header("x-test-user") ?? null },
    coach: null, hints: null, store, notebook: db ? new PostgresNotebookStore(db) : undefined,
  });
  const app = makeApp();
  const path = "/api/notebook";
  async function call(userId: string, data: Report) {
    const { id } = await store.create({ userId, scenarioId: "job-interview", targetRole: "Engineer", level: "mid", englishLevel: null });
    await store.complete(id, data);
    return id;
  }

  it("requires sign-in for reading, hiding and restoring", async () => {
    await request(app).get(path).expect(401);
    await request(app).put(path + "/x/got-it").expect(401);
    await request(app).delete(path + "/x/got-it").expect(401);
  });

  it("counts calls once, ranks repeats, and keeps the newest example and call links", async () => {
    const user = randomUUID();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-05-01T09:00Z"));
    const first = await call(user, report("I go", "I   WENT."));
    vi.setSystemTime(new Date("2026-05-02T09:00Z"));
    const second = await call(user, report("I goed", "I went!"));
    const last = await call(user, { ...buildReport([]), language: { status: "pending", startedAt: new Date().toISOString() },
      pronunciation: [{ word: "excellent", confidence: 0.3, context: "That was excellent" }] });
    const { body } = await request(app).get(path).set("x-test-user", user).expect(200);
    expect(body.items).toHaveLength(3);
    const [grammar, words, pronunciation] = body.items;
    expect(grammar).toMatchObject({
      kind: "grammar", original: "I goed", corrected: "I went!", detail: "Use the past tense.",
      count: 2, lastSeen: (await store.get(second))!.completedAt, sessions: [{ id: second }, { id: first }],
    });
    expect(words).toMatchObject({ kind: "words", count: 2, corrected: "Excellent", detail: "An excellent result." });
    expect(pronunciation).toMatchObject({ kind: "pronunciation", count: 1, corrected: "excellent", sessions: [{ id: last }] });
    expect(words.id).not.toEqual(pronunciation.id);
    expect(JSON.stringify(body)).not.toContain("metrics");
  });

  it("validates the source, persists Got it per user, and supports retries and undo", async () => {
    const a = randomUUID(), b = randomUUID();
    const sessionId = await call(a, report("I go", "I went"));
    const other = await call(b, report("I goed", "I went"));
    const list = async (user: string) => (await request(app).get(path).set("x-test-user", user).expect(200)).body.items;
    const [item] = await list(a);
    const url = path + "/" + item.id + "/got-it";
    const hide = (id: string) => request(app).put(url).set("x-test-user", a).send({ sessionId: id });
    await hide("bad-id").expect(400);
    await hide(other).expect(404);
    await hide(await call(a, buildReport([]))).expect(404);
    await hide(sessionId).expect(200);
    await hide(sessionId).expect(200);
    expect(await list(a)).toMatchObject([{ kind: "words" }]);
    if (db) expect((await request(makeApp()).get(path).set("x-test-user", a)).body.items).toHaveLength(1);
    expect(await list(b)).toMatchObject([{ original: "I goed", sessions: [{ id: other }] }, { kind: "words" }]);
    await request(app).delete(url).set("x-test-user", b).expect(200);
    expect(await list(a)).toHaveLength(1);
    await request(app).delete(url).set("x-test-user", a).expect(200);
    expect(await list(a)).toHaveLength(2);
  });

  it("ignores unfinished calls and reports without coaching", async () => {
    const user = randomUUID();
    await store.create({ userId: user, scenarioId: "job-interview", targetRole: "", level: "mid", englishLevel: null });
    await call(user, buildReport([]));
    await request(app).get(path).set("x-test-user", user).expect(200, { items: [] });
  });
});
