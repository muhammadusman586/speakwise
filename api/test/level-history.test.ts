import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { BackgroundJobs } from "../src/lib/jobs.js";
import { applyLanguage, buildReport } from "../src/modules/analysis/metrics.js";
import type { CefrLevel, LanguageAnalysis } from "../src/modules/analysis/types.js";
import { levelHistory } from "../src/modules/profile/history.js";
import { InMemoryProfileStore } from "../src/modules/profile/store.js";

const analysis = (level: CefrLevel): LanguageAnalysis => ({
  level, summary: "Good", grammarScore: 70, structureScore: 70, structureFeedback: "Good", corrections: [], betterAnswers: [], wordUpgrades: [],
});
const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");

function call(day: number, level: CefrLevel, count = 100, scenarioId: "viva" | "placement" = "viva") {
  const report = applyLanguage(buildReport([{ speaker: "user", text: words(count), start: 0, end: 60 }]), analysis(level));
  return { scenarioId, completedAt: new Date(Date.UTC(2026, 0, day)).toISOString(), report };
}
const check = (day: number, level: CefrLevel) => call(day, level, 20, "placement");
const levels = (...calls: ReturnType<typeof call>[]) => levelHistory(calls).map((p) => p.level);

describe("Level history", () => {
  it("starts from the first long call and ignores short ones", () => {
    expect(levels(call(1, "A2", 12), call(2, "B1"), call(3, "A2", 59))).toEqual(["B1"]);
    expect(levels(call(1, "B1", 12))).toEqual([]);
  });

  it("does not move for one odd call or for calls that disagree", () => {
    expect(levels(call(1, "B1"), call(2, "A2"), call(3, "B1"), call(4, "B2"), call(5, "A2"))).toEqual(["B1"]);
  });

  it("moves when two calls in a row agree, to the nearer level", () => {
    expect(levelHistory([call(1, "A2"), call(2, "C1"), call(3, "B1")])).toEqual([
      { level: "A2", at: "2026-01-01T00:00:00.000Z" },
      { level: "B1", at: "2026-01-03T00:00:00.000Z" },
    ]);
    expect(levels(call(1, "C1"), call(2, "B1"), call(3, "B2"))).toEqual(["C1", "B2"]);
    expect(levels(call(1, "A2"), call(2, "B1"), call(3, "B1"), call(4, "B2"))).toEqual(["A2", "B1"]);
  });

  it("trusts a level check at once and starts counting again after it", () => {
    expect(levels(call(1, "A2"), call(2, "B1"), check(3, "A2"), call(4, "B1"))).toEqual(["A2"]);
    expect(levels(call(1, "A2"), check(2, "B2"), call(3, "A2"))).toEqual(["A2", "B2"]);
  });

  it("orders by date and folds A1 and C2 into the coached levels", () => {
    expect(levels(call(3, "C2"), call(1, "A1"), call(2, "C2"))).toEqual(["A2", "C1"]);
  });
});

describe("Level after calls", () => {
  function setup() {
    let level: CefrLevel = "B1";
    let during = async () => {};
    const jobs = new BackgroundJobs();
    const profiles = new InMemoryProfileStore();
    const user = randomUUID();
    const app = createApp({
      auth: { middleware: (_req, _res, next) => next(), userIdFrom: (req) => req.header("x-test-user") ?? null },
      coach: { analyse: async () => { await during(); return analysis(level); } }, hints: null, jobs, profiles,
    });
    const as = { "x-test-user": user };
    return {
      profiles, user,
      onAnalyse(run: () => Promise<void>) { during = run; },
      list: async () => (await request(app).get("/api/sessions").set(as).expect(200)).body.levels,
      async talk(measured: CefrLevel, count = 100, scenarioId = "viva") {
        level = measured;
        const { body } = await request(app).post("/api/sessions").set(as).send({ scenarioId }).expect(201);
        const path = `/api/sessions/${body.session.id}`;
        await request(app).post(`${path}/transcript`).set(as).send({ segments: [{ speaker: "user", text: words(count), start: 0, end: 60 }] }).expect(202);
        await request(app).post(`${path}/complete`).set(as).expect(200);
        await jobs.idle();
        await new Promise((r) => setTimeout(r, 2));
        return (await profiles.get(user)).englishLevel;
      },
    };
  }

  it("keeps the level check result until two later calls agree", async () => {
    const s = setup();
    expect(await s.talk("B1", 20, "placement")).toBe("B1");
    expect(await s.talk("A2", 20)).toBe("B1");
    expect(await s.talk("B2")).toBe("B1");
    expect(await s.talk("B2")).toBe("B2");
    expect((await s.list()).map((p: { level: string }) => p.level)).toEqual(["B1", "B2"]);
    expect((await s.profiles.get(s.user)).levelSource).toBe("call");
  });

  it("keeps a level the learner picks while a report is being written", async () => {
    const s = setup();
    s.onAnalyse(async () => { await s.profiles.update(s.user, { englishLevel: "C1", levelSource: "self" }); });
    expect(await s.talk("B1")).toBe("C1");
  });
});
