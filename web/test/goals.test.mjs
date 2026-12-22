import assert from "node:assert/strict";
import test from "node:test";
import { goals, needsGoalPicker } from "../src/lib/goals.ts";

test("a saved goal alone does not complete onboarding", () => {
  assert.equal(needsGoalPicker({ goal: null, firstSpokenAt: null }), true);
  for (const { id } of goals) {
    assert.equal(needsGoalPicker({ goal: id, firstSpokenAt: null }), true);
  }
});

test("a returning learner sees Overview even with no goal or remaining calls", () => {
  assert.equal(needsGoalPicker({ goal: null, firstSpokenAt: "2026-01-01T00:00:00Z" }), false);
  assert.equal(needsGoalPicker(null), false);
});
