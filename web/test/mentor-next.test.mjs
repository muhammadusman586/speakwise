import assert from "node:assert/strict";
import test from "node:test";
import { upNext } from "../src/lib/mentor-next.ts";

const row = (problemId, status) => ({ problemId, status });
const suggestion = (problemId, reason = "A new pattern.") => ({ problemId, title: problemId, pattern: problemId, reason });
const progress = {
  problems: [row("tried", "tried"), row("easy", "new"), row("medium", "new"), row("helped", "solved")],
  next: suggestion("tried"),
  suggestions: [suggestion("tried"), suggestion("easy"), suggestion("medium"), suggestion("helped", "Solve it again.")],
};
const idOf = (...args) => upNext(...args)?.problemId ?? null;

test("up next skips problems solved only in the browser", () => {
  assert.equal(idOf(progress, [], "other"), "tried");
  assert.equal(idOf(progress, ["tried"], "other"), "easy");
  assert.equal(idOf(progress, ["tried", "easy"], "other"), "medium");
});

test("up next still offers a helped problem again", () => {
  assert.equal(idOf(progress, ["tried", "easy", "medium", "helped"], "other"), "helped");
});

test("up next stays hidden while the suggested problem is open", () => {
  assert.equal(idOf(progress, [], "tried"), null);
  assert.equal(idOf(progress, ["tried"], "tried"), "easy");
});

test("up next copes with an API that sends only next", () => {
  const older = { problems: progress.problems, next: progress.next };
  assert.equal(idOf(older, [], "other"), "tried");
  assert.equal(idOf(older, ["tried"], "other"), null);
  assert.equal(idOf({ ...older, next: null }, [], "other"), null);
  assert.equal(idOf(null, [], "other"), null);
});
