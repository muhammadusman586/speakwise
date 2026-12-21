import assert from "node:assert/strict";
import test from "node:test";
import { watchCallLoss } from "../src/app/practice/[id]/call-loss.ts";

test("slow first join never counts as a lost call", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const lost = t.mock.fn();
  watchCallLoss({ current: false }, false, lost);
  t.mock.timers.tick(60_000);
  assert.equal(lost.mock.callCount(), 0);
});

test("only a sustained loss after going live returns to the lobby", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const lost = t.mock.fn();
  const wasLive = { current: false };
  watchCallLoss(wasLive, true, lost);
  const cancel = watchCallLoss(wasLive, false, lost);
  t.mock.timers.tick(10_000);
  cancel();
  watchCallLoss(wasLive, true, lost);
  t.mock.timers.tick(30_000);
  assert.equal(lost.mock.callCount(), 0);
  watchCallLoss(wasLive, false, lost);
  t.mock.timers.tick(19_999);
  assert.equal(lost.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(lost.mock.callCount(), 1);
});
