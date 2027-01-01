import assert from "node:assert/strict";
import test from "node:test";
import { dashboardStats, focusSkill } from "../src/lib/stats.ts";

const scores = (overall, over = {}) => ({ fluency: 80, pace: 80, pauses: 80, confidence: 80, clarity: 80, grammar: 80, structure: 80, overall, ...over });
const call = (id, scenarioId, at, sc) => ({
  id, scenarioId, status: "completed", createdAt: at, completedAt: at,
  report: { scores: sc, metrics: { speakingTimeSec: 60, wordsPerMinute: 130, fillers: { perMinute: 1, breakdown: {} } } },
});

test("focus is the lowest skill, or null with fewer than two scores", () => {
  assert.equal(focusSkill(scores(70, { pauses: 40 })).key, "pauses");
  assert.equal(focusSkill(scores(70, { clarity: null, grammar: null, structure: null, pace: null, pauses: null, confidence: null })), null);
});

test("overview focus comes from the latest call, not the averages", () => {
  const sessions = [
    call("a", "viva", "2026-01-01T10:00:00Z", scores(60, { fluency: 20 })),
    call("b", "viva", "2026-01-02T10:00:00Z", scores(70, { pauses: 30 })),
  ];
  assert.equal(dashboardStats(sessions, "UTC").focus.key, "pauses");
});

test("score change compares only with the previous call of the same type", () => {
  const sessions = [
    call("a", "viva", "2026-01-01T10:00:00Z", scores(90)),
    call("b", "daily-drill", "2026-01-02T10:00:00Z", scores(60)),
    call("c", "viva", "2026-01-03T10:00:00Z", scores(85, { pace: 70 })),
  ];
  const s = dashboardStats(sessions, "UTC");
  assert.equal(s.scoreChange, -5);
  assert.equal(s.skills.find((k) => k.key === "pace").change, -10);
});

test("no score change when the latest call has no earlier call of its type", () => {
  const sessions = [
    call("a", "viva", "2026-01-01T10:00:00Z", scores(90)),
    call("b", "daily-drill", "2026-01-02T10:00:00Z", scores(60)),
  ];
  assert.equal(dashboardStats(sessions, "UTC").scoreChange, null);
});

test("a completed call without a report is unfinished, not scored", () => {
  const silent = { id: "s", scenarioId: "viva", status: "completed", createdAt: "2026-01-01T10:00:00Z", completedAt: "2026-01-01T10:01:00Z", report: null };
  const s = dashboardStats([silent, call("a", "viva", "2026-01-02T10:00:00Z", scores(80))], "UTC");
  assert.equal(s.completed, 1);
  assert.equal(s.unfinished, 1);
});

test("the calls per day chart uses the learner's own days", () => {
  const sessions = [call("a", "viva", "2026-01-01T20:00:00Z", scores(80))];
  const early = new Date("2026-01-02T01:00:00Z");
  assert.deepEqual(dashboardStats(sessions, "Asia/Karachi", early).daily.slice(-2), [0, 1]);
  assert.deepEqual(dashboardStats(sessions, "UTC", early).daily.slice(-2), [1, 0]);
});
