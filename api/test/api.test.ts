import { getScenario, type ScenarioId } from "../src/modules/scenarios/data.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { sql } from "drizzle-orm";
import { createApp } from "../src/app.js";
import type { AuthProvider } from "../src/lib/auth.js";
import { createDb, runMigrations } from "../src/db/client.js";
import { InMemorySessionStore, PostgresSessionStore, type SessionStore } from "../src/modules/sessions/store.js";
import { logger } from "../src/lib/logger.js";
import { BackgroundJobs } from "../src/lib/jobs.js";
import type { LanguageCoach } from "../src/modules/coach/language.js";
import type { LanguageAnalysis } from "../src/modules/analysis/types.js";
import type { HintCoach, Hint } from "../src/modules/coach/hint.js";
import { InMemoryProfileStore, PostgresProfileStore, type ProfileStore } from "../src/modules/profile/store.js";
import { MAX_HINTS_PER_SESSION } from "../src/modules/sessions/routes.js";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DiskRecordingFiles, MemoryRecordingFiles } from "../src/modules/recordings/files.js";
import { InMemoryMentorStore } from "../src/modules/mentor/store.js";

const makeApp = (deps: Parameters<typeof createApp>[0] = {}) => createApp({ hints: null, coach: null, ...deps });

const sampleHint: Hint = {
  starter: "In my current role, I mainly work on...",
  ideas: ["Your main project", "One result you are proud of"],
  phrases: ["I'm responsible for"],
  tip: "Pehle seedha jawab dein, phir ek example.",
};

function fakeHints() {
  const h = { calls: [] as Parameters<HintCoach["hint"]>[0][], hint: async (req: Parameters<HintCoach["hint"]>[0]) => {
    h.calls.push(req);
    return sampleHint;
  } };
  return h;
}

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

function fakeCoach() {
  const coach = { calls: 0, fail: false, lastCtx: undefined as unknown, analyse: async (_s: unknown, ctx: unknown) => {
    coach.calls++;
    coach.lastCtx = ctx;
    if (coach.fail) throw new Error("model down");
    return sampleAnalysis;
  } };
  return coach as LanguageCoach & { calls: number; fail: boolean; lastCtx: unknown };
}

const fakeAuth: AuthProvider = {
  middleware: (_req, _res, next) => next(),
  userIdFrom: (req) => req.header("x-test-user") ?? null,
};
const AS = { "x-test-user": "user_alice" };

const pgUrl = process.env.TEST_DATABASE_URL ?? "";
const pg = pgUrl ? createDb(pgUrl) : null;

beforeAll(async () => {
  if (!pg) return;
  await runMigrations(pg.db);
  await pg.db.execute(sql`TRUNCATE sessions, user_profiles CASCADE`);
});
afterAll(async () => {
  await pg?.pool.end();
});

it.skipIf(!pg)("backfills existing speech without resetting preferences or counting silent calls", async () => {
  const client = await pg!.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TEMP TABLE user_profiles (user_id text PRIMARY KEY, explain_in text DEFAULT 'en');
      CREATE TEMP TABLE sessions (id int, user_id text, created_at timestamptz);
      CREATE TEMP TABLE transcript_segments (session_id int, speaker text, text text, start_sec real);
      INSERT INTO user_profiles VALUES ('existing', 'ur');
      INSERT INTO sessions VALUES
        (1, 'existing', '2026-01-01 00:00Z'), (2, 'existing', '2026-01-02 00:00Z'),
        (3, 'silent', '2026-01-01 00:00Z'), (4, 'no-profile', '2026-01-01 00:00Z');
      INSERT INTO transcript_segments VALUES
        (1, 'agent', 'Hello', 0), (1, 'user', 'Hi', 4), (2, 'user', 'Hello', 1),
        (3, 'user', '  ', 1), (3, 'agent', 'Hello', 0), (4, 'user', 'Hello', 2);
    `);
    await client.query(await readFile(new URL("../drizzle/0009_goal_onboarding.sql", import.meta.url), "utf8"));
    const { rows } = await client.query("SELECT * FROM user_profiles ORDER BY user_id");
    expect(rows).toEqual([
      { user_id: "existing", explain_in: "ur", goal: null, first_spoken_at: new Date("2026-01-01T00:00:04Z") },
      { user_id: "no-profile", explain_in: "en", goal: null, first_spoken_at: new Date("2026-01-01T00:00:02Z") },
    ]);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
});

const stores: [string, () => SessionStore, () => ProfileStore][] = [["memory", () => new InMemorySessionStore(), () => new InMemoryProfileStore()]];
if (pg) stores.push(["postgres", () => new PostgresSessionStore(pg.db), () => new PostgresProfileStore(pg.db)]);

describe.each(stores)("API (%s store)", (_name, makeStore, makeProfiles) => {
  const store = makeStore();
  const app = makeApp({ auth: fakeAuth, store, profiles: makeProfiles(), recordings: new MemoryRecordingFiles() });

  const answer = "Um, I build tools for small shops in Lahore.";
  let completedAt = Date.now();
  async function recorded(userId: string, scenarioId: ScenarioId = "job-interview", text = answer, audio = true) {
    const { id } = await store.create({ userId, scenarioId, targetRole: "", level: "beginner", englishLevel: null });
    await store.appendTranscript(id, [
      { speaker: "agent", text: getScenario(scenarioId)!.openingLine, start: 0, end: 3 },
      { speaker: "user", text, start: 4, end: 14 },
    ]);
    vi.setSystemTime(++completedAt);
    try {
      await store.complete(id, null);
    } finally {
      vi.useRealTimers();
    }
    if (audio) await request(app).put(`/api/sessions/${id}/recording?durationSec=18&offsetSec=1`)
      .set("x-test-user", userId).set("content-type", "audio/webm").send(Buffer.from("test")).expect(201);
    return id;
  }

  const compare = (id: string, user = "compare") =>
    request(app).get(`/api/sessions/${id}/comparison`).set("x-test-user", user);

  it("compares only the earliest usable prior recording of the same learner and scenario", async () => {
    const other = await recorded("other-compare");
    await compare(other).expect(404);
    await recorded("compare", "client-call");
    await recorded("compare", "job-interview", answer, false);
    await recorded("compare", "job-interview", "Just me.");
    const first = await recorded("compare");
    await compare(first).expect(200, { comparison: null });
    await recorded("compare");
    const latest = await recorded("compare");
    const reads = vi.spyOn(store, "getTranscript");
    try {
      const { body } = await compare(latest).expect(200);
      const side = { start: 4, end: 14, text: answer, fillersPerMinute: 6, recording: { offsetSec: 1 } };
      expect(body.comparison).toMatchObject({
        question: getScenario("job-interview")!.openingLine,
        first: { ...side, sessionId: first },
        latest: { ...side, sessionId: latest },
      });
      expect(reads).toHaveBeenCalledTimes(3);
    } finally {
      reads.mockRestore();
    }
    await compare(await recorded("compare", "job-interview", answer, false)).expect(200, { comparison: null });
    await compare(await recorded("compare", "job-interview", "Hi")).expect(200, { comparison: null });
  });

  it("checks at most five earlier recordings", async () => {
    for (let i = 0; i < 5; i++) await recorded("limit-compare", "viva", "Too short.");
    await recorded("limit-compare", "viva");
    await compare(await recorded("limit-compare", "viva"), "limit-compare").expect(200, { comparison: null });
  });

  it.each(["daily-drill", "tech-interview"] as const)("skips variable questions in %s", async (scenario) => {
    await recorded("excluded", scenario);
    await compare(await recorded("excluded", scenario), "excluded").expect(200, { comparison: null });
  });

  it("keeps a new learner in onboarding until nonempty speech and validates goal choices", async () => {
    const user = { "x-test-user": "new-goal" };
    const profile = async () => (await request(app).get("/api/me/profile").set(user).expect(200)).body.profile;
    expect(await profile()).toMatchObject({ goal: null, firstSpokenAt: null });
    for (const goal of ["job-interview", null, "client-call", "viva"]) {
      await request(app).patch("/api/me/profile").set(user).send({ goal }).expect(200);
      expect((await profile()).goal).toBe(goal);
    }
    await request(app).patch("/api/me/profile").set(user).send({ goal: "tech-interview" }).expect(400);
    await request(app).patch("/api/me/profile").set(user).send({ firstSpokenAt: null }).expect(400);
    const { body } = await request(app).post("/api/sessions").set(user).send({ scenarioId: "viva" }).expect(201);
    await request(app).post(`/api/sessions/${body.session.id}/transcript`).set(user).send({
      segments: [
        { speaker: "agent", text: "Hello", start: 0, end: 2 },
        { speaker: "user", text: " \t", start: 2, end: 3 },
      ],
    }).expect(202);
    expect(await profile()).toMatchObject({ goal: "viva", firstSpokenAt: null });
  });

  it("keeps the earliest learner speech across out-of-order calls and deletion", async () => {
    const user = { "x-test-user": "existing-goal" };
    const profile = async () => (await request(app).get("/api/me/profile").set(user).expect(200)).body.profile;
    const base = Date.parse("2026-01-01T12:00:00Z");
    for (const [delay, earliest] of [[60000, 60000], [0, 0], [120000, 0]] as const) {
      const { body } = await request(app).post("/api/sessions").set(user).send({ scenarioId: "job-interview" }).expect(201);
      const path = `/api/sessions/${body.session.id}`;
      await request(app).post(`${path}/transcript`).set("x-agent-key", "test-agent-key").send({
        callStartMs: base + delay,
        segments: [
          { speaker: "agent", text: "Hello", start: 0, end: 1 },
          { speaker: "user", text: "Hi", start: 1.25, end: 2 },
          { speaker: "user", text: "I'm a developer", start: 3, end: 5 },
        ],
      }).expect(202);
      await request(app).post(`${path}/complete`).set(user).expect(200);
      await request(app).delete(path).set(user).expect(204);
      expect((await profile()).firstSpokenAt).toBe(new Date(base + earliest + 1250).toISOString());
    }
    await request(app).patch("/api/me/profile").set(user).send({ explainIn: "ur" }).expect(200);
    expect((await profile()).firstSpokenAt).toBe("2026-01-01T12:00:01.250Z");
  });

  it("only lets the owner delete a call and removes its audio, transcript and report", async () => {
    const dir = await mkdtemp(join(tmpdir(), "speakwise-delete-"));
    try {
      const recordings = new DiskRecordingFiles(dir);
      const client = request(makeApp({ auth: fakeAuth, store, profiles: makeProfiles(), recordings }));
      const created = await client.post("/api/sessions").set(AS).send({ scenarioId: "job-interview" }).expect(201);
      const id = created.body.session.id;
      const path = `/api/sessions/${id}`;
      await client.post(`${path}/transcript`).set(AS).send({
        segments: [{ speaker: "user", text: "I build web apps.", start: 0, end: 3 }],
      }).expect(202);
      await client.post(`${path}/complete`).set(AS).expect(200);
      const audio = Buffer.from("call audio");
      const upload = await client.put(`${path}/recording?durationSec=3`).set(AS).type("audio/webm").send(audio).expect(201);

      await client.delete(path).expect(401);
      await client.delete(path).set("x-agent-key", "test-agent-key").expect(401);
      await client.delete(path).set("x-test-user", "user_bob").expect(404);
      expect(await recordings.read(id)).toEqual(audio);
      expect(await store.getTranscript(id)).toHaveLength(1);
      await client.get(`${path}/report`).set(AS).expect(200);

      await client.delete(path).set(AS).expect(204);
      expect(await recordings.read(id)).toBeNull();
      expect(await store.getTranscript(id)).toEqual([]);
      expect(await store.get(id)).toBeUndefined();
      // A PUT that passed its initial owner check before deletion must not recreate audio.
      expect(await store.saveRecording(id, upload.body.recording, recordings, audio)).toBe(false);
      expect(await recordings.read(id)).toBeNull();
      for (const suffix of ["", "/transcript", "/report", "/replay", "/recording"]) {
        await client.get(path + suffix).set(AS).expect(404);
      }
      await client.delete(path).set(AS).expect(404);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("joins a recording sent in parts and deletes every part with the call", async () => {
    const dir = await mkdtemp(join(tmpdir(), "speakwise-parts-"));
    try {
      const recordings = new DiskRecordingFiles(dir);
      const client = request(makeApp({ auth: fakeAuth, store, profiles: makeProfiles(), recordings }));
      const created = await client.post("/api/sessions").set(AS).send({ scenarioId: "job-interview" }).expect(201);
      const id = created.body.session.id;
      const path = `/api/sessions/${id}`;
      const send = (part: number, body: string) =>
        client.put(`${path}/recording?durationSec=9&part=${part}&parts=3`).set(AS).type("audio/webm").send(Buffer.from(body));

      expect((await send(0, "one").expect(202)).body.recording).toBeNull();
      expect((await client.get(`${path}/replay`).set(AS)).body.recording).toBeNull();
      await client.get(`${path}/recording`).set(AS).expect(404);
      expect((await send(2, "three").expect(409)).body.error.code).toBe("recording_incomplete");
      await send(1, "two").expect(202);
      expect((await send(2, "three").expect(201)).body.recording).toMatchObject({ bytes: 11, parts: 3, durationSec: 9 });

      const got = await Promise.all([0, 1, 2].map((part) => client.get(`${path}/recording?part=${part}`).set(AS).buffer(true).parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => cb(null, Buffer.concat(chunks)));
      }).expect(200)));
      expect(Buffer.concat(got.map((r) => r.body as Buffer)).toString()).toBe("onetwothree");
      await client.get(`${path}/recording?part=3`).set(AS).expect(404);
      await client.get(`${path}/recording?part=1`).set("x-test-user", "user_bob").expect(404);
      await send(3, "four").expect(400);

      expect(await readdir(dir)).toHaveLength(3);
      await client.delete(path).set(AS).expect(204);
      expect(await readdir(dir)).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  async function recordingUpload() {
    const recordings = new MemoryRecordingFiles();
    const client = request(makeApp({ auth: fakeAuth, store, profiles: makeProfiles(), recordings }));
    const created = await client.post("/api/sessions").set(AS).send({ scenarioId: "job-interview" }).expect(201);
    const id = created.body.session.id;
    const path = `/api/sessions/${id}`;
    const send = (part: number, body: string, durationSec = 9, parts = 3) =>
      client.put(`${path}/recording`).query({ durationSec, offsetSec: 0.15, part, parts }).set(AS).type("audio/webm").send(Buffer.from(body));
    const replay = async () => (await client.get(`${path}/replay`).set(AS).expect(200)).body.recording;
    return { recordings, id, send, replay };
  }

  it("keeps a finished recording through late retries without rewriting audio", async () => {
    const { recordings, send, replay } = await recordingUpload();
    await send(0, "one").expect(202);
    await send(1, "two").expect(202);
    const finished = (await send(2, "three").expect(201)).body.recording;
    await send(0, "one").expect(202);
    expect(await replay()).toEqual(finished);
    recordings.save = async () => {
      throw new Error("write unavailable");
    };
    await send(1, "two").expect(202);
    expect((await send(2, "three").expect(201)).body.recording).toEqual(finished);
    recordings.read = async () => {
      throw new Error("read unavailable");
    };
    await send(1, "two").expect(500);
    expect(await replay()).toEqual(finished);
  });

  it("never finishes a replacement with old parts or a late last part from another upload", async () => {
    const { id, send, replay } = await recordingUpload();
    await send(0, "one").expect(202);
    await send(1, "two").expect(202);
    await send(2, "three").expect(201);
    await send(0, "first", 10).expect(202);
    expect((await store.listByUser(AS["x-test-user"])).find((s) => s.id === id)?.recording).toBeNull();
    expect(await replay()).toBeNull();
    expect((await send(2, "last", 10).expect(409)).body.error.code).toBe("recording_incomplete");
    await send(1, "middle", 10).expect(202);
    await send(2, "three").expect(409);
    expect(await replay()).toBeNull();
    await send(2, "last", 10).expect(201);
    expect(await replay()).toMatchObject({ bytes: 15, durationSec: 10 });
  });

  it("rejects conflicting retries without changing a recording's files or byte count", async () => {
    const { recordings, id, send, replay } = await recordingUpload();
    await send(0, "one").expect(202);
    await send(1, "two").expect(202);
    await send(1, "changed").expect(409);
    const finished = (await send(2, "three").expect(201)).body.recording;
    await send(0, "longer").expect(409);
    await send(1, "new").expect(409);
    await send(2, "longer tail").expect(409);
    expect(await replay()).toEqual(finished);
    expect(finished.bytes).toBe(11);
    expect(await Promise.all([0, 1, 2].map(async (part) => (await recordings.read(id, part))?.toString()))).toEqual(["one", "two", "three"]);
  });

  it("keeps replay hidden if a replacement write fails, then accepts a fresh upload", async () => {
    const { recordings, send, replay } = await recordingUpload();
    await send(0, "old", 9, 1).expect(201);
    const save = recordings.save.bind(recordings);
    recordings.save = async () => {
      throw new Error("write unavailable");
    };
    await send(0, "new", 10, 2).expect(500);
    expect(await replay()).toBeNull();
    recordings.save = save;
    await send(1, "tail", 10, 2).expect(409);
    await send(0, "new", 10, 2).expect(202);
    await send(1, "tail", 10, 2).expect(201);
    expect(await replay()).toMatchObject({ bytes: 7, parts: 2 });
  });

  it("rejects a recording part above the size limit", async () => {
    const created = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "job-interview" }).expect(201);
    await request(app).put(`/api/sessions/${created.body.session.id}/recording?durationSec=9`).set(AS)
      .type("audio/webm").send(Buffer.alloc(4 * 1024 * 1024 + 1)).expect(413);
  });

  it("rolls back a deletion if recording removal fails and permits retry", async () => {
    const recordings = new MemoryRecordingFiles();
    const client = request(makeApp({ auth: fakeAuth, store, profiles: makeProfiles(), recordings }));
    const created = await client.post("/api/sessions").set(AS).send({ scenarioId: "job-interview" }).expect(201);
    const path = `/api/sessions/${created.body.session.id}`;
    const remove = recordings.remove.bind(recordings);
    recordings.remove = async () => { throw new Error("disk unavailable"); };
    await client.delete(path).set(AS).expect(500);
    await client.get(path).set(AS).expect(200);
    recordings.remove = remove;
    await client.delete(path).set(AS).expect(204);
  });

  it("health check", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("lists scenarios without the internal agent prompt", async () => {
    const res = await request(app).get("/api/scenarios");
    expect(res.body.scenarios.filter((s: { kind: string }) => s.kind === "practice")).toHaveLength(5);
    expect(res.body.scenarios.find((s: { id: string }) => s.id === "placement").kind).toBe("placement");
    expect(res.body.scenarios[0].agentPrompt).toBeUndefined();
  });

  it("lists, starts and compares visa interviews", async () => {
    const user = { "x-test-user": "visa" };
    const { body: list } = await request(app).get("/api/scenarios").expect(200);
    const visa = list.scenarios.find((s: { id: string }) => s.id === "visa-interview");
    expect(visa).toMatchObject({ kind: "practice", title: "Visa interview", defaultDurationMin: 5 });
    expect(visa.agentPrompt).toBeUndefined();

    const { body } = await request(app).post("/api/sessions").set(user).send({ scenarioId: "visa-interview" }).expect(201);
    expect(body.session).toMatchObject({ scenarioId: "visa-interview", status: "created" });

    const first = await recorded("visa", "visa-interview");
    const latest = await recorded("visa", "visa-interview");
    const { body: compared } = await compare(latest, "visa").expect(200);
    expect(compared.comparison).toMatchObject({
      question: visa.openingLine,
      first: { sessionId: first, text: answer },
      latest: { sessionId: latest, text: answer },
    });
  });

  it("hides calls without speech or a report after 24 hours", async () => {
    const owner = { "x-test-user": "history" };
    const create = async () => (await request(app).post("/api/sessions").set(owner)
      .send({ scenarioId: "viva" }).expect(201)).body.session.id as string;
    const list = async () => (await request(app).get("/api/sessions").set(owner).expect(200))
      .body.sessions.map((s: { id: string }) => s.id);
    const empty = await create();
    const silent = await create();
    const spoken = await create();
    const done = await create();
    for (const id of [silent, spoken, done]) {
      await request(app).post(`/api/sessions/${id}/transcript`).set(owner).send({ segments: [
        { speaker: "agent", text: "Hello", start: 0, end: 1 },
        { speaker: "user", text: id === silent ? "  " : "Hello there", start: 2, end: 4 },
      ] }).expect(202);
    }

    await request(app).post(`/api/sessions/${done}/complete`).set(owner).expect(200);
    expect(await list()).toHaveLength(4);
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 23 * 3600_000);
    try {
      expect(await list()).toHaveLength(4);
      clock.mockReturnValue(now + 25 * 3600_000);
      expect((await list()).sort()).toEqual([spoken, done].sort());
      await request(app).get(`/api/sessions/${empty}`).set(owner).expect(200);
      expect(await store.getTranscript(spoken)).toHaveLength(2);
    } finally {
      clock.mockRestore();
    }
  });

  it("validates session input", async () => {
    const res = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "nope" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("uses an optional job title only for a job interview that has not started", async () => {
    const { config } = await import("../src/config.js");
    const original = { ...config };
    Object.assign(config, { livekitEnabled: true, LIVEKIT_API_KEY: "fixture", LIVEKIT_API_SECRET: "x".repeat(32) });
    try {
      const create = async (scenarioId: string) =>
        (await request(app).post("/api/sessions").set(AS).send({ scenarioId }).expect(201)).body.session.id as string;
      const join = (id: string, body: object) => request(app).post(`/api/sessions/${id}/token`).set(AS).send(body);
      const role = async (id: string) => (await store.get(id))?.targetRole;
      const id = await create("job-interview");
      await join(id, { jobTitle: "x".repeat(81) }).expect(400);
      await join(id, { jobTitle: " Teacher " }).expect(200);
      expect(await role(id)).toBe("Teacher");
      const agentUrl = `/api/agent/sessions/${id}`;
      const agentKey = { "x-agent-key": "test-agent-key" };
      expect((await request(app).get(agentUrl).set(agentKey).expect(200)).body.instructions).toContain("Teacher");
      await request(app).post(`${agentUrl}/start`).set(agentKey).expect(200);
      await join(id, { jobTitle: "Accountant" }).expect(200);
      expect(await role(id)).toBe("Teacher");

      const cleared = await create("job-interview");
      await join(cleared, { jobTitle: "Teacher" }).expect(200);
      await join(cleared, { jobTitle: "" }).expect(200);
      expect(await role(cleared)).toBe("");

      const viva = await create("viva");
      await join(viva, { jobTitle: "Teacher" }).expect(200);
      expect(await role(viva)).toBe("");
    } finally {
      Object.assign(config, original);
    }
  });

  it("rejoins the same learner and restores saved turns after repeated refreshes", async () => {
    const { config } = await import("../src/config.js");
    const original = { ...config };
    Object.assign(config, { livekitEnabled: true, LIVEKIT_API_KEY: "fixture", LIVEKIT_API_SECRET: "x".repeat(32) });
    try {
      const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
      const id = body.session.id;
      const join = () => request(app).post(`/api/sessions/${id}/token`).set(AS).send({}).expect(200);
      const first = (await join()).body;
      const start = () => request(app).post(`/api/agent/sessions/${id}/start`).set("x-agent-key", "test-agent-key");
      expect((await Promise.all([start(), start()])).map(r => r.status).sort()).toEqual([200, 409]);
      const segments = [{ speaker: "agent", text: "Why?", start: 0, end: 2 }, { speaker: "user", text: "To save time.", start: 4, end: 7 }];
      await request(app).post(`/api/sessions/${id}/transcript`).set(AS).send({ segments }).expect(202);
      const claims = (token: string) => JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString());
      expect(claims(first.token).roomConfig.departureTimeout).toBe(120);
      expect(JSON.parse(claims(first.token).metadata)).toEqual({ sessionId: id, scenarioId: "viva" });
      for (let n = 0; n < 2; n++) {
        const resumed = (await join()).body;
        expect(resumed.roomName).toBe(first.roomName);
        expect(claims(resumed.token).sub).toBe(claims(first.token).sub);
        expect(claims(resumed.token).roomConfig).toBeUndefined();
        expect(resumed.transcript).toEqual(segments);
      }
      await request(app).post(`/api/sessions/${id}/token`).set({ "x-test-user": "bob" }).expect(404);
      const end = `/api/sessions/${id}/end`;
      await request(app).post(end).set({ "x-test-user": "bob" }).expect(404);
      await request(app).post(end).set(AS).expect(200);
      await request(app).post(`/api/sessions/${id}/transcript`).set("x-agent-key", "test-agent-key").send({
        segments: [{ speaker: "user", text: "My last answer.", start: 9, end: 12 }],
      }).expect(202);
      await request(app).post(`/api/sessions/${id}/token`).set(AS).expect(409);
      await start().expect(409);
      const finish = () => request(app).post(`/api/sessions/${id}/complete`).set(AS).expect(200);
      const report = (await finish()).body.report;
      await request(app).post(end).set(AS).expect(200);
      expect((await finish()).body.report).toEqual(report);
      expect(report.metrics.totalWords).toBe(6);
      await request(app).put(`/api/sessions/${id}/recording?offsetSec=-75&durationSec=20`).set(AS)
        .set("content-type", "audio/webm").send(Buffer.from("resumed")).expect(201);
      expect((await store.get(id))?.transcriptSegments).toBe(3);
      await request(app).post(`/api/sessions/${id}/token`).set(AS).expect(409);
    } finally {
      Object.assign(config, original);
    }
  });

  it("does not discard the final learner turn when completing a silent call", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" }).expect(201);
    const id = body.session.id;
    await store.endCall(id);
    const before = await store.getTranscript(id);
    await store.appendTranscript(id, [{ speaker: "user", text: "Final answer", start: 0, end: 1 }]);
    expect(await store.complete(id, null, before.length)).toBe(false);
    const result = await request(app).post(`/api/sessions/${id}/complete`).set(AS).expect(200);
    expect(result.body.report.metrics.totalWords).toBe(2);
  });

  it.each(["owner", "agent"])("completes a silent call without a report when ended by the %s", async (actor) => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" }).expect(201);
    const id = body.session.id;
    const base = `/api/sessions/${id}`;
    const agent = { "x-agent-key": "test-agent-key" };
    const headers = actor === "agent" ? agent : AS;
    await request(app).post(`/api/agent/sessions/${id}/start`).set(agent).expect(200);
    if (actor === "agent") {
      await request(app).post(`${base}/transcript`).set(agent).send({ segments: [
        { speaker: "agent", text: "Hello", start: 0, end: 1 },
        { speaker: "user", text: "   ", start: 2, end: 3 },
      ] }).expect(202);
    }
    await request(app).post(`${base}/end`).set(headers).expect(200);
    await request(app).post(`${base}/complete`).set(headers).expect(200, { report: null });
    expect(await store.get(id)).toMatchObject({ status: "completed", completedAt: expect.any(String), report: null });
    await request(app).post(`${base}/complete`).set(AS).expect(200, { report: null });
    await request(app).post(`${base}/token`).set(AS).expect(409);
  });

  it("tells the agent the call status, including once it is ending", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" }).expect(201);
    const id = body.session.id;
    const agent = { "x-agent-key": "test-agent-key" };
    const status = `/api/agent/sessions/${id}/status`;
    await request(app).get(status).set(AS).expect(401);
    await request(app).get(status).set(agent).expect(200, { status: "created" });
    await request(app).post(`/api/agent/sessions/${id}/start`).set(agent).expect(200);
    await request(app).get(status).set(agent).expect(200, { status: "in_progress" });
    await request(app).post(`/api/sessions/${id}/end`).set(AS).expect(200);
    await request(app).get(status).set(agent).expect(200, { status: "ending" });
    await request(app).post(`/api/sessions/${id}/transcript`).set(agent).send({ segments: [{ speaker: "user", text: "Late last sentence", start: 5, end: 7 }] }).expect(202);
    await request(app).post(`/api/sessions/${id}/complete`).set(agent).expect(200);
    await request(app).get(status).set(agent).expect(200, { status: "completed" });
    await request(app).get(`/api/agent/sessions/00000000-0000-4000-8000-000000000000/status`).set(agent).expect(404);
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
    expect(res.body.error.message).not.toMatch(/LIVEKIT/);
  });

  it("returns 404 for unknown sessions and routes", async () => {
    expect((await request(app).get("/api/sessions/missing").set(AS)).status).toBe(400);
    expect((await request(app).get("/api/sessions/00000000-0000-4000-8000-000000000000").set(AS)).status).toBe(404);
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

  it("stores a concurrent retry once, even if it arrives again after a later turn", async () => {
    const profiles = makeProfiles();
    const speech = vi.spyOn(profiles, "recordSpeech");
    const client = request(makeApp({ auth: fakeAuth, store, profiles }));
    const { id } = await store.create({ userId: "retry", scenarioId: "viva", targetRole: "", level: "", englishLevel: null });
    const path = `/api/sessions/${id}/transcript`;
    const segments = [{ speaker: "user", text: "Yes.", start: 0, end: 1 }];
    const send = (expectedCount: number) => client.post(path).set("x-agent-key", "test-agent-key").send({ segments, expectedCount });
    await Promise.all([send(0).expect(202), send(0).expect(202)]);
    expect(await store.getTranscript(id)).toEqual(segments);
    expect(speech).toHaveBeenCalledOnce();
    await send(1).expect(202);
    await store.endCall(id);
    expect((await send(0).expect(202)).body).toEqual({ transcriptSegments: 2, appended: false });
    expect((await store.getTranscript(id)).map((s) => s.text)).toEqual(["Yes.", "Yes."]);
    expect(speech).toHaveBeenCalledTimes(2);
    expect((await store.get(id))?.status).toBe("ending");
    await store.complete(id, null);
    await send(0).expect(409);
  });

  it("resumes from the full legacy count and refuses to skip or overwrite a position", async () => {
    const { id } = await store.create({ userId: "resume", scenarioId: "viva", targetRole: "", level: "", englishLevel: null });
    const agent = { "x-agent-key": "test-agent-key" };
    const turn = { speaker: "agent", text: "Why?", start: 0, end: 1 };
    const send = (body: object) => request(app).post(`/api/sessions/${id}/transcript`).set(agent).send(body);
    await send({ segments: Array(7).fill(turn) }).expect(202, { transcriptSegments: 7 });
    await send({ segments: [turn] }).expect(202, { transcriptSegments: 8 });
    const brief = (await request(app).get(`/api/agent/sessions/${id}`).set(agent).expect(200)).body;
    expect(brief.recentTurns).toHaveLength(6);
    expect(brief.transcriptSegments).toBe(8);
    await send({ segments: [turn], expectedCount: -1 }).expect(400);
    await send({ segments: [turn], expectedCount: 9 }).expect(409);
    await send({ segments: [turn], expectedCount: brief.transcriptSegments }).expect(202, { transcriptSegments: 9, appended: true });
    await send({ segments: [{ ...turn, text: "Other job" }], expectedCount: 8 }).expect(202, { transcriptSegments: 9, appended: false });
    expect(await store.getTranscript(id)).toHaveLength(9);
  });

  it("continues restarted batches, words, replay and report on the same clock", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "job-interview" });
    const id = body.session.id;
    const path = `/api/sessions/${id}`;
    const agent = { "x-agent-key": "test-agent-key" };
    const brief = async () => (await request(app).get(`/api/agent/sessions/${id}`).set(agent).expect(200)).body;
    expect(await brief()).toMatchObject({ elapsedSec: 0, recentTurns: [] });
    const append = (start: number) => request(app).post(path + "/transcript").set(agent).send({ segments: [
      { speaker: "agent", text: "Why?", start, end: start + 2 },
      { speaker: "user", text: "I like it", start: start + 2.5, end: start + 7,
        words: [{ word: "I", start: start + 2.5, end: start + 3 }] },
    ] }).expect(202);
    await append(0);
    await append(30);
    const resumed = await brief();
    expect(resumed.elapsedSec).toBe(37);
    expect(resumed.recentTurns.at(-1)).toEqual({ speaker: "user", text: "I like it" });
    await append(0);
    const transcript = await store.getTranscript(id);
    expect(transcript.map(s => s.start)).toEqual([0, 2.5, 30, 32.5, 37, 39.5]);
    expect(transcript.at(-1)?.words?.[0]).toMatchObject({ start: 39.5, end: 40 });
    const recordingApp = makeApp({ auth: fakeAuth, store, profiles: makeProfiles(), recordings: new MemoryRecordingFiles() });
    await request(recordingApp).put(path + "/recording?offsetSec=-37&durationSec=7").set(AS)
      .set("content-type", "audio/webm").send(Buffer.from("rejoined")).expect(201);
    const result = await request(app).post(path + "/complete").set(AS).expect(200);
    expect(result.body.report.metrics).toMatchObject({ totalWords: 9, speakingTimeSec: 13.5, pauses: { avgResponseDelaySec: 0.5 } });
    const replay = (await request(app).get(path + "/replay").set(AS).expect(200)).body;
    expect(replay.durationSec).toBe(44);
    expect(replay.segments.map((s: { start: number }) => s.start)).toEqual([0, 2.5, 30, 32.5, 37, 39.5]);
  });

  it("serializes competing transcript uploads and fixes overlaps inside a batch", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    const id = body.session.id;
    const turn = { speaker: "user" as const, text: "hello", start: 0, end: 2 };
    await Promise.all([store.appendTranscript(id, [turn, turn]), store.appendTranscript(id, [turn])]);
    expect((await store.getTranscript(id)).map(t => t.start)).toEqual([0, 2, 4]);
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

  it("runs a technical interview: problem, saved code, report with test result", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "tech-interview" });
    const id = body.session.id;
    expect(body.session.problemId).toBeTruthy();

    const prob = await request(app).get(`/api/sessions/${id}/problem`).set(AS);
    expect(prob.status).toBe(200);
    expect(prob.body.problem.tests.length).toBeGreaterThan(0);
    expect(prob.body.problem.notes).toBeUndefined();

    const brief = await request(app).get(`/api/agent/sessions/${id}`).set("x-agent-key", "test-agent-key");
    expect(brief.body.problem.id).toBe(body.session.problemId);
    expect(brief.body.instructions).toContain("Hint ladder");

    const code = "function f() { return 1; }";
    const run = { passed: 2, total: 5, results: [{ passed: false, input: "[1]", expected: "2", actual: "1" }] };
    expect((await request(app).put(`/api/sessions/${id}/code`).set(AS).send({ code, run })).status).toBe(204);
    expect((await request(app).put(`/api/sessions/${id}/code`).set(AS).send({ code: 5 })).status).toBe(400);

    await request(app).post(`/api/sessions/${id}/transcript`).set(AS).send({
      segments: [{ speaker: "user", text: "I would use a hash map to remember what I have seen.", start: 1, end: 4 }],
    });
    const done = await request(app).post(`/api/sessions/${id}/complete`).set(AS);
    expect(done.body.report.technical).toMatchObject({ problemId: body.session.problemId, code, passed: 2 });
    expect((await request(app).put(`/api/sessions/${id}/code`).set(AS).send({ code, run: null })).status).toBe(409);
  });

  it("has no coding problem outside the technical interview", async () => {
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    expect(body.session.problemId).toBeNull();
    expect((await request(app).get(`/api/sessions/${body.session.id}/problem`).set(AS)).status).toBe(404);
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

describe.each(stores)("Language coach (%s store)", (_name, makeStore, makeProfiles) => {
  const LONG_ANSWER = "Um, I am working here since 2 years as a frontend developer and I am doing very good work with the React team every day.";

  async function finishedCall(app: ReturnType<typeof createApp>, answer = LONG_ANSWER, scenarioId = "job-interview", as = AS) {
    const { body } = await request(app).post("/api/sessions").set(as).send({ scenarioId });
    const id = body.session.id as string;
    await request(app).post(`/api/sessions/${id}/transcript`).set(as).send({
      segments: [
        { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 2 },
        { speaker: "user", text: answer, start: 2.5, end: 12 },
      ],
    });
    const done = await request(app).post(`/api/sessions/${id}/complete`).set(as);
    return { id, done };
  }

  it("returns the speech report at once, then adds grammar feedback in the background", async () => {
    const coach = fakeCoach();
    const jobs = new BackgroundJobs();
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles(), coach, jobs });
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
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles(), coach, jobs });
    const { id } = await finishedCall(app);
    await jobs.idle();
    expect((await request(app).get(`/api/sessions/${id}/report`).set(AS)).body.report.language.status).toBe("failed");

    coach.fail = false;
    const retry = await request(app).post(`/api/sessions/${id}/analyse`).set(AS);
    expect(retry.status).toBe(202);
    await jobs.idle();
    expect((await request(app).get(`/api/sessions/${id}/report`).set(AS)).body.report.language.status).toBe("ready");

    await request(app).post(`/api/sessions/${id}/analyse`).set(AS);
    await jobs.idle();
    expect(coach.calls).toBe(2);
  });

  it("skips the analysis when the learner said too little", async () => {
    const coach = fakeCoach();
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles(), coach, jobs: new BackgroundJobs() });
    const { done } = await finishedCall(app, "Yes, sure.");
    expect(done.body.report.language.status).toBe("skipped");
    expect(coach.calls).toBe(0);
  });

  it("has no language section when no coach is configured", async () => {
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles() });
    const { done } = await finishedCall(app);
    expect(done.body.report.language).toBeNull();
    expect(done.body.report.scores.grammar).toBeNull();
  });
});

describe.each(stores)("Level and explanation language (%s store)", (_name, makeStore, makeProfiles) => {
  const LONG_ANSWER = "I am from Lahore and I am working as a developer. Daily I go to office and write the code for our mobile app with my team.";
  const as = (id: string) => ({ "x-test-user": id });

  async function callWithAnalysis(app: ReturnType<typeof createApp>, user: Record<string, string>, scenarioId: string) {
    const { body } = await request(app).post("/api/sessions").set(user).send({ scenarioId });
    const id = body.session.id as string;
    await request(app).post(`/api/sessions/${id}/transcript`).set(user).send({
      segments: [
        { speaker: "agent", text: "Where are you from?", start: 0, end: 2 },
        { speaker: "user", text: LONG_ANSWER, start: 2.5, end: 12 },
      ],
    });
    await request(app).post(`/api/sessions/${id}/complete`).set(user);
    return id;
  }

  it("starts with no level and English explanations, and saves settings", async () => {
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles() });
    const u = as("user_dana");
    const first = await request(app).get("/api/me/profile").set(u);
    expect(first.body.profile).toMatchObject({ englishLevel: null, explainIn: "en" });

    const saved = await request(app).patch("/api/me/profile").set(u).send({ explainIn: "roman-ur", englishLevel: "A2" });
    expect(saved.body.profile).toMatchObject({ explainIn: "roman-ur", englishLevel: "A2", levelSource: "self" });
    expect((await request(app).patch("/api/me/profile").set(u).send({ explainIn: "french" })).status).toBe(400);
    expect((await request(app).get("/api/me/profile")).status).toBe(401);
  });

  it("sets the level from the placement call and adapts the next call to it", async () => {
    const coach = fakeCoach();
    const jobs = new BackgroundJobs();
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles(), coach, jobs });
    const u = as("user_eve");
    await request(app).patch("/api/me/profile").set(u).send({ explainIn: "ur" });

    await callWithAnalysis(app, u, "placement");
    await jobs.idle();
    const { body } = await request(app).get("/api/me/profile").set(u);
    expect(body.profile).toMatchObject({ englishLevel: "B1", levelSource: "placement" });
    expect(coach.lastCtx).toMatchObject({ explainIn: "ur" });

    const next = await request(app).post("/api/sessions").set(u).send({ scenarioId: "job-interview" });
    expect(next.body.session.englishLevel).toBe("B1");
    const brief = await request(app).get(`/api/agent/sessions/${next.body.session.id}`).set("x-agent-key", "test-agent-key");
    expect(brief.body.instructions).toContain("CEFR B1");
    expect(brief.body.voice.speechSpeed).toBeLessThan(1);
    expect(brief.body.englishLevel).toBe("B1");
  });

  it("keeps a level the learner chose until they retake the level check", async () => {
    const jobs = new BackgroundJobs();
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles(), coach: fakeCoach(), jobs });
    const u = as("user_hira");
    await request(app).patch("/api/me/profile").set(u).send({ englishLevel: "C1" });

    await callWithAnalysis(app, u, "job-interview");
    await jobs.idle();
    expect((await request(app).get("/api/me/profile").set(u)).body.profile).toMatchObject({ englishLevel: "C1", levelSource: "self" });

    await callWithAnalysis(app, u, "placement");
    await jobs.idle();
    expect((await request(app).get("/api/me/profile").set(u)).body.profile).toMatchObject({ englishLevel: "B1", levelSource: "placement" });
  });

  it("speaks the same way to everyone in the level check", async () => {
    const profiles = makeProfiles();
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles });
    const u = as("user_finn");
    await request(app).patch("/api/me/profile").set(u).send({ englishLevel: "A2" });
    const s = await request(app).post("/api/sessions").set(u).send({ scenarioId: "placement" });
    const brief = await request(app).get(`/api/agent/sessions/${s.body.session.id}`).set("x-agent-key", "test-agent-key");
    expect(brief.body.instructions).not.toContain("beginner");
    expect(brief.body.voice.speechSpeed).toBe(0.95);
  });

  it("gives beginners a slower, more patient coach", async () => {
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles() });
    const u = as("user_gul");
    await request(app).patch("/api/me/profile").set(u).send({ englishLevel: "A2" });
    const s = await request(app).post("/api/sessions").set(u).send({ scenarioId: "client-call" });
    const brief = await request(app).get(`/api/agent/sessions/${s.body.session.id}`).set("x-agent-key", "test-agent-key");
    expect(brief.body.instructions).toContain("beginner");
    expect(brief.body.voice).toMatchObject({ speechSpeed: 0.85, minEndpointingDelayMs: 1200 });
  });
});

describe.each(stores)("I'm stuck hints (%s store)", (_name, makeStore, makeProfiles) => {
  async function hintCall(auth = fakeAuth) {
    const store = makeStore();
    const hint = vi.fn<HintCoach["hint"]>().mockResolvedValue(sampleHint);
    const client = request(makeApp({ auth, store, profiles: makeProfiles(), hints: { hint } }));
    const { body } = await client.post("/api/sessions").set(AS).send({ scenarioId: "viva" }).expect(201);
    const id = body.session.id;
    const path = `/api/sessions/${id}`;
    const ask = (fromCoach = false) => client.post(`${path}/hint`).set(AS).send({ question: "Why?", fromCoach });
    return { store, hint, client, id, path, ask };
  }

  it.each([1, 10])("counts only the success after %i failed hints", async (failures) => {
    const { ask, hint, store, id } = await hintCall();
    for (let i = 0; i < failures; i++) {
      hint.mockRejectedValueOnce(new Error("offline"));
      await ask().expect(502);
    }
    expect((await ask().expect(200)).body).toMatchObject({ hintsUsed: 1, hintsLeft: 9 });
    expect(await store.get(id)).toMatchObject({ hintsUsed: 1, nudgesUsed: 0 });
  });

  it("restores failed coach nudges independently", async () => {
    const { ask, hint, store, id } = await hintCall();
    await ask().expect(200);
    hint.mockRejectedValue(new Error("offline"));
    for (let i = 0; i < 10; i++) await ask(true).expect(502);
    hint.mockResolvedValue(sampleHint);
    expect((await ask(true).expect(200)).body).toMatchObject({ hintsUsed: 1, hintsLeft: 9 });
    expect(await store.get(id)).toMatchObject({ hintsUsed: 1, nudgesUsed: 1 });
  });

  it("reserves the last two hints in parallel and releases only the failure", async () => {
    const { ask, hint, store, id } = await hintCall();
    for (let i = 0; i < 8; i++) await ask().expect(200);
    const failed = Promise.withResolvers<Hint>();
    const success = Promise.withResolvers<Hint>();
    hint.mockReturnValueOnce(failed.promise).mockReturnValueOnce(success.promise);
    const first = ask().then((res) => res.status);
    await vi.waitFor(() => expect(hint).toHaveBeenCalledTimes(9));
    const second = ask().then((res) => res.body);
    await vi.waitFor(() => expect(hint).toHaveBeenCalledTimes(10));
    await ask().expect(429);
    expect(hint).toHaveBeenCalledTimes(10);
    failed.reject(new Error("offline"));
    expect(await first).toBe(502);
    success.resolve(sampleHint);
    expect(await second).toMatchObject({ hintsUsed: 9, hintsLeft: 1 });
    expect((await ask().expect(200)).body).toMatchObject({ hintsUsed: 10, hintsLeft: 0 });
    await ask().expect(429);
    expect((await store.get(id))?.hintsUsed).toBe(10);
  });

  it("rate limits failures across both budgets", async () => {
    const { ask, hint } = await hintCall();
    hint.mockRejectedValue(new Error("offline"));
    for (let i = 0; i < 30; i++) await ask(i % 2 === 0).expect(502);
    expect((await ask().expect(429)).body.error.code).toBe("rate_limited");
    expect(hint).toHaveBeenCalledTimes(30);
  });

  it("discards an answer after completion and corrects the report count", async () => {
    const { ask, hint, client, path } = await hintCall();
    await client
      .post(`${path}/transcript`)
      .set(AS)
      .send({ segments: [{ speaker: "user", text: "Hello.", start: 0, end: 1 }] })
      .expect(202);
    await ask().expect(200);
    hint.mockImplementationOnce(async () => {
      await client.post(`${path}/complete`).set(AS).expect(200);
      return sampleHint;
    });
    await ask().expect(409);
    expect((await client.get(path).set(AS)).body.session.hintsUsed).toBe(1);
  });

  it("discards an answer after deletion", async () => {
    const { ask, hint, client, path } = await hintCall();
    hint.mockImplementationOnce(async () => {
      await client.delete(path).set(AS).expect(204);
      return sampleHint;
    });
    await ask().expect(404);
    await client.get(path).set(AS).expect(404);
  });

  it("releases a hint if the connection closes before the answer", async () => {
    let disconnect: () => void;
    const { ask, hint, store, id } = await hintCall({
      ...fakeAuth,
      middleware: (_req, res, next) => {
        disconnect = () => res.destroy();
        next();
      },
    });
    hint.mockImplementationOnce(async () => {
      disconnect();
      return sampleHint;
    });
    await expect(ask()).rejects.toMatchObject({ code: "ECONNRESET" });
    await vi.waitFor(async () => expect((await store.get(id))?.hintsUsed).toBe(0));
  });

  it("keeps both counters nonnegative on release", async () => {
    const { store, id } = await hintCall();
    await store.releaseHint(id, "learner");
    await store.releaseHint(id, "coach");
    expect(await store.get(id)).toMatchObject({ hintsUsed: 0, nudgesUsed: 0 });
  });

  it("keeps the 502 and omits learner words when release also fails", async () => {
    const { ask, hint, store, id } = await hintCall();
    const words = "private learner answer";
    hint.mockRejectedValue(new Error(words));
    vi.spyOn(store, "releaseHint").mockRejectedValue(new Error(words));
    const warn = vi.spyOn(logger, "warn").mockImplementation(() => {});
    try {
      expect((await ask().expect(502)).body.error.code).toBe("hint_failed");
      expect(warn.mock.calls).toEqual([
        [{ sessionId: id }, "hint failed"],
        [{ sessionId: id, kind: "learner" }, "hint release failed"],
      ]);
    } finally {
      warn.mockRestore();
    }
  });

  it("returns a hint in the learner's language and counts it", async () => {
    const hints = fakeHints();
    const profiles = makeProfiles();
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles, hints });
    const u = { "x-test-user": "user_hana" };
    await request(app).patch("/api/me/profile").set(u).send({ explainIn: "roman-ur", englishLevel: "A2" });
    const { body } = await request(app).post("/api/sessions").set(u).send({ scenarioId: "job-interview", targetRole: "QA Engineer" });
    const id = body.session.id;

    const res = await request(app).post(`/api/sessions/${id}/hint`).set(u).send({ question: "Tell me about yourself." });
    expect(res.status).toBe(200);
    expect(res.body.hint.starter).toBe(sampleHint.starter);
    expect(res.body).toMatchObject({ hintsUsed: 1, hintsLeft: MAX_HINTS_PER_SESSION - 1 });
    expect(hints.calls[0]).toMatchObject({ question: "Tell me about yourself.", explainIn: "roman-ur", englishLevel: "A2", targetRole: "QA Engineer" });
    expect((await request(app).get(`/api/sessions/${id}`).set(u)).body.session.hintsUsed).toBe(1);

    expect((await request(app).post(`/api/sessions/${id}/hint`).set(u).send({ question: "" })).status).toBe(400);
    expect((await request(app).post(`/api/sessions/${id}/hint`).set({ "x-test-user": "user_other" }).send({ question: "Hi?" })).status).toBe(404);
  });

  it("keeps hints the coach shows after a pause out of the learner's count", async () => {
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles(), hints: fakeHints() });
    const id = (await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" })).body.session.id;
    const res = await request(app).post(`/api/sessions/${id}/hint`).set(AS).send({ question: "Why?", fromCoach: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ hintsUsed: 0, hintsLeft: MAX_HINTS_PER_SESSION });
    const session = (await request(app).get(`/api/sessions/${id}`).set(AS)).body.session;
    expect(session).toMatchObject({ hintsUsed: 0, nudgesUsed: 1 });
  });

  it("stops after the hint limit and after the call ends", async () => {
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles(), hints: fakeHints() });
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    const id = body.session.id;
    for (let i = 0; i < MAX_HINTS_PER_SESSION; i++) {
      expect((await request(app).post(`/api/sessions/${id}/hint`).set(AS).send({ question: "Why?" })).status).toBe(200);
    }
    expect((await request(app).post(`/api/sessions/${id}/hint`).set(AS).send({ question: "Why?" })).status).toBe(429);

    const other = (await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" })).body.session.id;
    await request(app).post(`/api/sessions/${other}/transcript`).set(AS).send({ segments: [{ speaker: "user", text: "Hello there.", start: 0, end: 1 }] });
    await request(app).post(`/api/sessions/${other}/complete`).set(AS);
    expect((await request(app).post(`/api/sessions/${other}/hint`).set(AS).send({ question: "Why?" })).status).toBe(409);
  });

  it("returns 503 when hints are not configured", async () => {
    const app = makeApp({ auth: fakeAuth, store: makeStore(), profiles: makeProfiles() });
    const { body } = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "viva" });
    expect((await request(app).post(`/api/sessions/${body.session.id}/hint`).set(AS).send({ question: "Why?" })).status).toBe(503);
  });
});

describe("code mentor", () => {
  it("lists problems without the private notes, and only to signed-in users", async () => {
    const app = makeApp({ auth: fakeAuth });
    expect((await request(app).get("/api/mentor/problems")).status).toBe(401);
    const res = await request(app).get("/api/mentor/problems").set(AS);
    expect(res.status).toBe(200);
    expect(res.body.problems.length).toBeGreaterThanOrEqual(6);
    expect(res.body.problems[0].tests.length).toBeGreaterThan(0);
    expect(res.body.problems.every((p: object) => !("notes" in p))).toBe(true);
  });

  it("gives the agent every problem with its notes", async () => {
    const app = makeApp({ auth: fakeAuth });
    expect((await request(app).get("/api/agent/mentor/problems")).status).toBe(401);
    const res = await request(app).get("/api/agent/mentor/problems").set("x-agent-key", "test-agent-key");
    expect(res.status).toBe(200);
    expect(res.body.problems[0].notes.hintLadder.length).toBeGreaterThan(0);
  });

  it("needs sign-in for a call", async () => {
    const app = makeApp({ auth: fakeAuth });
    expect((await request(app).post("/api/mentor/token").send({})).status).toBe(401);
  });

  const AGENT = { "x-agent-key": "test-agent-key" };
  const attempt = (over: object = {}) => ({
    userId: "user_alice", problemId: "pair-sum", solved: false, linesDictated: 0, checkIns: 0,
    testRuns: 1, bestPassed: 2, totalTests: 5, timeSec: 300, ...over,
  });

  it("records attempts from the agent only, and checks them", async () => {
    const app = makeApp({ auth: fakeAuth, mentors: new InMemoryMentorStore() });
    expect((await request(app).post("/api/agent/mentor/attempts").send(attempt())).status).toBe(401);
    expect((await request(app).post("/api/agent/mentor/attempts").set(AGENT).send(attempt({ problemId: "nope" }))).status).toBe(404);
    expect((await request(app).post("/api/agent/mentor/attempts").set(AGENT).send(attempt({ testRuns: -1 }))).status).toBe(400);
    expect((await request(app).post("/api/agent/mentor/attempts").set(AGENT).send(attempt())).status).toBe(201);
  });

  it("shows progress to the learner, with what to do next", async () => {
    const app = makeApp({ auth: fakeAuth, mentors: new InMemoryMentorStore() });
    const empty = await request(app).get("/api/mentor/progress").set(AS);
    expect(empty.status).toBe(200);
    expect(empty.body.progress.solved).toBe(0);
    expect(empty.body.progress.next.problemId).toBe("pair-sum");

    await request(app).post("/api/agent/mentor/attempts").set(AGENT).send(attempt());
    const tried = (await request(app).get("/api/mentor/progress").set(AS)).body.progress;
    expect(tried.problems[0]).toMatchObject({ status: "tried", bestPassed: 2 });
    expect(tried.next.problemId).toBe("pair-sum");
    expect(tried.next.reason).toMatch(/2 of 5/);

    await request(app).post("/api/agent/mentor/attempts").set(AGENT).send(attempt({ solved: true, bestPassed: 5, linesDictated: 1 }));
    const solved = (await request(app).get("/api/mentor/progress").set(AS)).body.progress;
    expect(solved.solved).toBe(1);
    expect(solved.problems[0]).toMatchObject({ status: "solved", help: "dictated", attempts: 2 });
    expect(solved.next.problemId).not.toBe("pair-sum");

    // Someone else's attempts do not show.
    await request(app).post("/api/agent/mentor/attempts").set(AGENT).send(attempt({ userId: "other", problemId: "balanced-brackets", solved: true }));
    expect((await request(app).get("/api/mentor/progress").set(AS)).body.progress.solved).toBe(1);

    const history = await request(app).get("/api/agent/mentor/history?userId=user_alice").set(AGENT);
    expect(history.body.briefs["pair-sum"]).toMatch(/dictated line/);
    expect(history.body.briefs["balanced-brackets"]).toMatch(/new to them/);
  });
});

describe("daily drill", () => {
  it("practises the first tip from the latest report and stops at three minutes", async () => {
    const app = makeApp({ auth: fakeAuth });
    const first = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "daily-drill" });
    expect(first.status).toBe(201);
    expect(first.body.session.focus).toMatch(/three parts/);

    const call = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "job-interview" });
    await request(app).post(`/api/sessions/${call.body.session.id}/transcript`).set(AS).send({
      segments: [
        { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 2 },
        { speaker: "user", text: "Um, I am, um, a developer and, uh, I build things, um, mostly.", start: 6, end: 12 },
      ],
    });
    const done = await request(app).post(`/api/sessions/${call.body.session.id}/complete`).set(AS);
    const tip = done.body.report.practiseNext[0];

    const drill = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "daily-drill" });
    expect(drill.body.session.focus).toBe(tip);
    const brief = await request(app).get(`/api/agent/sessions/${drill.body.session.id}`).set("x-agent-key", "test-agent-key");
    expect(brief.body.timeLimitSec).toBe(180);
    expect(brief.body.focus).toBe(tip);
    expect(brief.body.instructions).toContain(tip);
  });
});

describe("call replay", () => {
  const app = makeApp({ auth: fakeAuth, recordings: new MemoryRecordingFiles() });
  const audio = Buffer.from("fake-webm-bytes");

  async function finishedCall() {
    const created = await request(app).post("/api/sessions").set(AS).send({ scenarioId: "job-interview" });
    const id = created.body.session.id as string;
    await request(app).post(`/api/sessions/${id}/transcript`).set(AS).send({
      segments: [
        { speaker: "agent", text: "Tell me about yourself.", start: 0, end: 2 },
        { speaker: "user", text: "Um, I am a frontend developer.", start: 5, end: 8 },
      ],
    });
    await request(app).post(`/api/sessions/${id}/complete`).set(AS);
    return id;
  }

  it("saves and serves the recording to its owner only", async () => {
    const id = await finishedCall();
    expect((await request(app).get(`/api/sessions/${id}/recording`).set(AS)).status).toBe(404);

    const put = await request(app).put(`/api/sessions/${id}/recording?offsetSec=1.5&durationSec=20`).set(AS).set("content-type", "audio/webm;codecs=opus").send(audio);
    expect(put.status).toBe(201);
    expect(put.body.recording).toMatchObject({ mime: "audio/webm", bytes: audio.length, offsetSec: 1.5, durationSec: 20 });

    const got = await request(app).get(`/api/sessions/${id}/recording`).set(AS).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => cb(null, Buffer.concat(chunks)));
    });
    expect(got.status).toBe(200);
    expect(got.headers["content-type"]).toContain("audio/webm");
    expect(Buffer.compare(got.body as Buffer, audio)).toBe(0);

    const bob = { "x-test-user": "user_bob" };
    expect((await request(app).get(`/api/sessions/${id}/recording`).set(bob)).status).toBe(404);
    expect((await request(app).put(`/api/sessions/${id}/recording?durationSec=1`).set(bob).set("content-type", "audio/webm").send(audio)).status).toBe(404);
  });

  it("rejects audio it can't play and needs a duration", async () => {
    const id = await finishedCall();
    expect((await request(app).put(`/api/sessions/${id}/recording?durationSec=5`).set(AS).set("content-type", "audio/wav").send(audio)).status).toBe(415);
    expect((await request(app).put(`/api/sessions/${id}/recording`).set(AS).set("content-type", "audio/webm").send(audio)).status).toBe(400);
  });

  it("returns the timeline with markers", async () => {
    const id = await finishedCall();
    const res = await request(app).get(`/api/sessions/${id}/replay`).set(AS);
    expect(res.status).toBe(200);
    expect(res.body.recording).toBeNull();
    expect(res.body.durationSec).toBe(8);
    expect(res.body.segments).toHaveLength(2);
    const kinds = res.body.markers.map((m: { kind: string }) => m.kind);
    expect(kinds).toEqual(expect.arrayContaining(["slow-start", "filler"]));
  });
});

describe.runIf(pg)("Postgres persistence", () => {
  it("keeps sessions after the app restarts", async () => {
    const first = makeApp({ auth: fakeAuth, store: new PostgresSessionStore(pg!.db) });
    const { body } = await request(first).post("/api/sessions").set({ "x-test-user": "user_carol" }).send({ scenarioId: "viva" });
    const second = makeApp({ auth: fakeAuth, store: new PostgresSessionStore(pg!.db) });
    const res = await request(second).get(`/api/sessions/${body.session.id}`).set({ "x-test-user": "user_carol" });
    expect(res.status).toBe(200);
    expect(res.body.session.scenarioId).toBe("viva");
  });
});
