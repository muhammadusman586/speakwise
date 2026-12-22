import assert from "node:assert/strict";
import test from "node:test";
import { duration } from "../src/lib/duration.ts";

test("rounds before splitting minutes and seconds", () => {
  assert.equal(duration(119.6), "2m 0s");
  assert.equal(duration(59.7), "1m 0s");
  assert.equal(duration(42.2), "42s");
  assert.equal(duration(95), "1m 35s");
});
