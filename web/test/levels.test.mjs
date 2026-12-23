import assert from "node:assert/strict";
import test from "node:test";
import { levelProgress } from "../src/lib/levels.ts";

const at = (day) => new Date(Date.UTC(2026, 0, day)).toISOString();
const path = (...points) => points.map(([level, day]) => ({ level, at: at(day) }));
const profile = (englishLevel, levelSource = "call") => ({ englishLevel, levelSource });

test("progress says where the learner started and how long it took", () => {
  assert.equal(levelProgress(path(["B1", 1], ["B2", 22]), profile("B2")), "Up from B1 in 3 weeks");
  assert.equal(levelProgress(path(["A2", 1], ["B1", 2]), profile("B1")), "Up from A2 in 1 day");
  assert.equal(levelProgress(path(["A2", 1], ["B1", 1]), profile("B1")), "Up from A2");
});

test("progress stays quiet without a real rise", () => {
  assert.equal(levelProgress([], profile(null)), null);
  assert.equal(levelProgress(path(["B1", 1]), profile("B1")), null);
  assert.equal(levelProgress(path(["B2", 1], ["B1", 9]), profile("B1")), null);
  assert.equal(levelProgress(path(["B1", 1], ["B2", 9]), profile("B2", "self")), null);
  assert.equal(levelProgress(path(["B1", 1], ["B2", 9]), profile("B1")), null);
  assert.equal(levelProgress(path(["B1", 1], ["B2", 9]), null), null);
});
