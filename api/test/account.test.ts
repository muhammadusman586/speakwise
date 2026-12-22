import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { sql } from "drizzle-orm";
import { createApp } from "../src/app.js";
import { createDb, runMigrations } from "../src/db/client.js";
import type { AuthProvider } from "../src/lib/auth.js";
import { BackgroundJobs } from "../src/lib/jobs.js";
import type { LanguageCoach } from "../src/modules/coach/language.js";
import { InMemoryMentorStore, PostgresMentorStore } from "../src/modules/mentor/store.js";
import { InMemoryNotebookStore, PostgresNotebookStore } from "../src/modules/notebook/store.js";
import { InMemoryProfileStore, PostgresProfileStore } from "../src/modules/profile/store.js";
import { MemoryRecordingFiles } from "../src/modules/recordings/files.js";
import { InMemorySessionStore, PostgresSessionStore } from "../src/modules/sessions/store.js";

const auth: AuthProvider = {
  middleware: (_req, _res, next) => next(),
  userIdFrom: (req) => req.header("x-test-user") ?? null,
};
const pg = process.env.TEST_DATABASE_URL ? createDb(process.env.TEST_DATABASE_URL) : null;

beforeAll(async () => {
  if (pg) await runMigrations(pg.db);
});
afterAll(async () => {
  await pg?.pool.end();
});

describe.each(pg ? ["memory", "postgres"] : ["memory"])("Delete account (%s)", (mode) => {
  function setup(coach: LanguageCoach | null = null) {
    const db = mode === "postgres" ? pg!.db : null;
    const store = db ? new PostgresSessionStore(db) : new InMemorySessionStore();
    const profiles = db ? new PostgresProfileStore(db) : new InMemoryProfileStore();
    const mentors = db ? new PostgresMentorStore(db) : new InMemoryMentorStore();
    const notebook = db ? new PostgresNotebookStore(db) : new InMemoryNotebookStore(store);
    const recordings = new MemoryRecordingFiles();
    const jobs = new BackgroundJobs();
    const removed: string[] = [];
    const accounts = { fail: false, remove: async (userId: string) => {
      if (accounts.fail) throw new Error("Clerk is down");
      removed.push(userId);
    } };
    const app = createApp({ auth, store, profiles, mentors, notebook, recordings, accounts, jobs, coach, hints: null });
    return { app, store, profiles, mentors, notebook, recordings, accounts, removed, jobs };
  }
  type Setup = ReturnType<typeof setup>;

  async function fill({ app, profiles, mentors, notebook }: Setup, userId: string, calls: number) {
    const ids: string[] = [];
    for (let i = 0; i < calls; i++) {
      const { body } = await request(app).post("/api/sessions").set("x-test-user", userId).send({ scenarioId: "job-interview" }).expect(201);
      const id = body.session.id as string;
      ids.push(id);
      await request(app).post(`/api/sessions/${id}/transcript`).set("x-test-user", userId)
        .send({ segments: [{ speaker: "user", text: "I build web apps for small companies every day.", start: 0, end: 4 }] }).expect(202);
      await request(app).put(`/api/sessions/${id}/recording?durationSec=4`).set("x-test-user", userId)
        .set("content-type", "audio/webm").send(Buffer.from("audio")).expect(201);
    }
    await profiles.update(userId, { goal: "viva", englishLevel: "B2" });
    await notebook.setHidden(userId, "item", true);
    await mentors.add({ userId, problemId: "pair-sum", solved: true, linesDictated: 0, checkIns: 0, testRuns: 1, bestPassed: 5, totalTests: 5, timeSec: 60 });
    return ids;
  }

  async function traces({ store, profiles, mentors, notebook, recordings }: Setup, userId: string, ids: string[]) {
    const audio = await Promise.all(ids.map((id) => recordings.sizes(id)));
    const transcripts = await Promise.all(ids.map((id) => store.getTranscript(id)));
    const profile = await profiles.get(userId);
    return {
      calls: (await store.listByUser(userId)).length,
      audio: audio.filter((a) => a.size).length,
      transcripts: transcripts.filter((t) => t.length).length,
      goal: profile.goal,
      spoke: profile.firstSpokenAt !== null,
      ticks: (await notebook.hidden(userId)).size,
      attempts: (await mentors.list(userId)).length,
    };
  }
  const nothing = { calls: 0, audio: 0, transcripts: 0, goal: null, spoke: false, ticks: 0, attempts: 0 };

  it("removes everything the learner has and leaves other learners alone", async () => {
    const s = setup();
    const [gone, stays] = [randomUUID(), randomUUID()];
    const mine = await fill(s, gone, 7);
    const theirs = await fill(s, stays, 2);
    await request(s.app).delete("/api/me").set("x-test-user", gone).expect(204);
    expect(await traces(s, gone, mine)).toEqual(nothing);
    expect(await traces(s, stays, theirs)).toEqual({ calls: 2, audio: 2, transcripts: 2, goal: "viva", spoke: true, ticks: 1, attempts: 1 });
    expect(s.removed).toEqual([gone]);
  });

  it("needs a signed-in learner", async () => {
    const s = setup();
    await request(s.app).delete("/api/me").expect(401);
    expect(s.removed).toEqual([]);
  });

  it("keeps the account when a recording can't be removed, and finishes on retry", async () => {
    const s = setup();
    const user = randomUUID();
    const ids = await fill(s, user, 2);
    const remove = s.recordings.remove.bind(s.recordings);
    s.recordings.remove = async () => { throw new Error("bucket down"); };
    await request(s.app).delete("/api/me").set("x-test-user", user).expect(500);
    expect(s.removed).toEqual([]);
    expect((await traces(s, user, ids)).calls).toBe(2);
    s.recordings.remove = remove;
    await request(s.app).delete("/api/me").set("x-test-user", user).expect(204);
    expect(await traces(s, user, ids)).toEqual(nothing);
  });

  it("can be retried when closing the account fails", async () => {
    const s = setup();
    const user = randomUUID();
    const ids = await fill(s, user, 1);
    s.accounts.fail = true;
    await request(s.app).delete("/api/me").set("x-test-user", user).expect(500);
    s.accounts.fail = false;
    await request(s.app).delete("/api/me").set("x-test-user", user).expect(204);
    expect(await traces(s, user, ids)).toEqual(nothing);
    expect(s.removed).toEqual([user]);
  });

  it("does not bring the profile back when a report finishes after deletion", async () => {
    let finish = () => {};
    const wait = new Promise<void>((resolve) => { finish = resolve; });
    const s = setup({ analyse: async () => {
      await wait;
      return { level: "B1", summary: "", grammarScore: 60, structureScore: 60, structureFeedback: "", corrections: [], betterAnswers: [], wordUpgrades: [] };
    } });
    const user = randomUUID();
    const { body } = await request(s.app).post("/api/sessions").set("x-test-user", user).send({ scenarioId: "job-interview" });
    const id = body.session.id as string;
    await request(s.app).post(`/api/sessions/${id}/transcript`).set("x-test-user", user)
      .send({ segments: [{ speaker: "user", text: "I build web apps for small companies every day and I enjoy it very much. ".repeat(4), start: 0, end: 30 }] }).expect(202);
    const done = await request(s.app).post(`/api/sessions/${id}/complete`).set("x-test-user", user).expect(200);
    expect(done.body.report.language.status).toBe("pending");
    await request(s.app).delete("/api/me").set("x-test-user", user).expect(204);
    finish();
    await s.jobs.idle();
    expect((await s.profiles.get(user)).englishLevel).toBeNull();
  });
});

it.skipIf(!pg)("covers every table that holds learner data", async () => {
  const { rows } = await pg!.db.execute(sql`select table_name from information_schema.columns where table_schema = 'public' and column_name in ('user_id', 'session_id') order by table_name`);
  expect(rows.map((r) => r.table_name)).toEqual(["mentor_attempts", "notebook_dismissals", "sessions", "transcript_segments", "user_profiles"]);
});
