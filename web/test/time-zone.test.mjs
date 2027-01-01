import assert from "node:assert/strict";
import test from "node:test";
import { dashboardStats } from "../src/lib/stats.ts";
import { greeting, pickTimeZone } from "../src/lib/time-zone.ts";

process.env.TZ = "UTC";

const KARACHI = "Asia/Karachi";
const NEW_YORK = "America/New_York";
const KIRITIMATI = "Pacific/Kiritimati";

const scores = { fluency: 80, pace: 80, pauses: 80, confidence: 80, clarity: 80, grammar: 80, structure: 80, overall: 80 };
const report = { scores, metrics: { speakingTimeSec: 60, wordsPerMinute: 130, fillers: { perMinute: 1, breakdown: {} } } };
const call = (at, scenarioId = "viva") => ({ id: at, scenarioId, status: "completed", createdAt: at, completedAt: at, report });
const statsAt = (zone, now, ...times) =>
  dashboardStats(
    times.map((at) => call(at)),
    zone,
    new Date(now),
  );

test("calls on Monday 2 AM and Tuesday 9 PM are a 2-day streak", () => {
  assert.equal(statsAt(KARACHI, "2026-12-15T22:00:00+05:00", "2026-12-14T02:00:00+05:00", "2026-12-15T21:00:00+05:00").streak, 2);
});

test("calls on Monday 9 PM and Wednesday 1 AM are a 1-day streak", () => {
  assert.equal(statsAt(KARACHI, "2026-12-16T09:00:00+05:00", "2026-12-14T21:00:00+05:00", "2026-12-16T01:00:00+05:00").streak, 1);
});

test("yesterday's streak still counts before today's call, and a missed day ends it", () => {
  const calls = ["2026-12-14T21:00:00+05:00", "2026-12-15T21:00:00+05:00"];
  assert.equal(statsAt(KARACHI, "2026-12-16T23:59:00+05:00", ...calls).streak, 2);
  assert.equal(statsAt(KARACHI, "2026-12-17T00:01:00+05:00", ...calls).streak, 0);
});

test("a drill last night leaves today's drill open", () => {
  const drill = [call("2026-12-15T21:00:00+05:00", "daily-drill")];
  assert.equal(dashboardStats(drill, KARACHI, new Date("2026-12-15T23:59:00+05:00")).drillToday, true);
  assert.equal(dashboardStats(drill, KARACHI, new Date("2026-12-16T04:00:00+05:00")).drillToday, false);
});

test("chart labels use the learner's date", () => {
  const at = "2026-12-14T20:30:00Z";
  assert.match(statsAt(KARACHI, at, at).trend[0].label, /15/);
  assert.match(statsAt(NEW_YORK, at, at).trend[0].label, /14/);
});

test("a streak in New York survives the clocks going forward", () => {
  const days = ["2026-03-06T23:30:00-05:00", "2026-03-07T23:30:00-05:00", "2026-03-08T23:30:00-04:00", "2026-03-09T00:10:00-04:00"];
  assert.equal(statsAt(NEW_YORK, "2026-03-09T00:15:00-04:00", ...days).streak, 4);
  assert.equal(statsAt(NEW_YORK, "2026-03-09T00:15:00-04:00", ...days.slice(0, 3)).streak, 3);
});

test("a streak in New York survives the clocks going back", () => {
  const days = ["2026-10-31T00:10:00-04:00", "2026-11-01T00:10:00-04:00", "2026-11-02T23:50:00-05:00"];
  assert.equal(statsAt(NEW_YORK, "2026-11-02T23:55:00-05:00", ...days).streak, 3);
  assert.equal(statsAt(NEW_YORK, "2026-11-02T23:55:00-05:00", days[0], days[2]).streak, 1);
});

test("a streak in Kiritimati follows its own calendar, 14 hours ahead", () => {
  const days = ["2026-12-31T00:30:00+14:00", "2027-01-01T23:30:00+14:00"];
  assert.equal(statsAt(KIRITIMATI, "2027-01-01T23:45:00+14:00", ...days).streak, 2);
});

test("this week is the last 7 times 24 hours in every zone", () => {
  for (const zone of [KARACHI, NEW_YORK, KIRITIMATI]) {
    assert.equal(statsAt(zone, "2026-12-15T12:00:00Z", "2026-12-08T11:59:59Z", "2026-12-08T12:00:00Z").thisWeek, 1);
  }
});

test("the greeting follows the learner's clock", () => {
  const greetings = (zone, offset) => ["00:00", "11:59", "12:00", "16:59", "17:00", "22:00"].map((time) => greeting(zone, new Date(`2026-12-15T${time}:00${offset}`)));
  const expected = ["Good morning", "Good morning", "Good afternoon", "Good afternoon", "Good evening", "Good evening"];
  assert.deepEqual(greetings(KARACHI, "+05:00"), expected);
  assert.deepEqual(greetings(NEW_YORK, "-05:00"), expected);
  assert.deepEqual(greetings(KIRITIMATI, "+14:00"), expected);
});

test("the first valid zone wins, and unknown values never throw", () => {
  assert.equal(pickTimeZone(KARACHI, NEW_YORK), KARACHI);
  for (const bad of [undefined, null, "", "Mars/Base", "+05:00", "Etc/Unknown", "Asia/Karachi; path=/", "../../etc/passwd", "<script>", "A".repeat(4000)]) {
    assert.equal(pickTimeZone(bad, NEW_YORK), NEW_YORK);
    assert.equal(pickTimeZone(bad, bad), "UTC");
  }
  assert.equal(pickTimeZone(), "UTC");
});
