import assert from "node:assert/strict";
import test from "node:test";
import { uploadParts } from "../src/lib/upload-parts.ts";

const MB = 1024 * 1024;
const MINUTE = 60_000;
const small = [new Blob(["a"]), new Blob(["b"]), new Blob(["c"])];
const fail = (status, code = null) => Object.assign(new Error(`Request failed (${status})`), { status, code });
const flush = () => new Promise((r) => setImmediate(r));

function start(t, parts, respond) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const run = { sent: [], at: [], signals: [], most: 0, state: "running" };
  let active = 0;
  uploadParts(parts, async (part, body, signal) => {
    assert.equal(body, parts[part]);
    run.sent.push(part);
    run.at.push(Date.now());
    run.signals.push(signal);
    run.most = Math.max(run.most, ++active);
    try {
      await respond(run.sent.length, part, signal);
    } finally {
      active--;
    }
  }).then(
    () => {
      run.state = "saved";
    },
    (e) => {
      run.state = "failed";
      run.error = e;
    },
  );
  run.pass = async (ms) => {
    await flush();
    for (let left = ms; left > 0; left -= 500) {
      t.mock.timers.tick(Math.min(500, left));
      await flush();
    }
  };
  return run;
}

const hang = (signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

for (const [name, error] of [
  ["network error", new TypeError("Failed to fetch")],
  ["429", fail(429)],
  ["503", fail(503)],
]) {
  test(`a part is sent again after one ${name}`, async (t) => {
    const run = start(t, [small[0]], async (n) => {
      if (n === 1) throw error;
    });
    await run.pass(999);
    assert.deepEqual(run.sent, [0]);
    await run.pass(1);
    assert.deepEqual(run.sent, [0, 0]);
    assert.equal(run.state, "saved");
  });
}

test("a failed middle part is retried in order without resending saved parts", async (t) => {
  const run = start(t, small, async (n) => {
    if (n === 2 || n === 3) throw fail(500);
  });
  await run.pass(3_000);
  assert.deepEqual(run.sent, [0, 1, 1, 1, 2]);
  assert.equal(run.state, "saved");
  assert.equal(run.most, 1);
});

for (const status of [401, 404, 409, 413]) {
  test(`${status} stops the upload at once`, async (t) => {
    const run = start(t, small, async (n) => {
      if (n === 2) throw fail(status, "other");
    });
    await run.pass(MINUTE);
    assert.deepEqual(run.sent, [0, 1]);
    assert.equal(run.error.status, status);
  });
}

test("a missing earlier part sends every part again", async (t) => {
  const run = start(t, small, async (n) => {
    if (n === 3) throw fail(409, "recording_incomplete");
  });
  await run.pass(0);
  assert.deepEqual(run.sent, [0, 1, 2, 0, 1, 2]);
  assert.equal(run.state, "saved");
});

test("a second missing part report stops the upload", async (t) => {
  const run = start(t, small, async (_, part) => {
    if (part === 2) throw fail(409, "recording_incomplete");
  });
  await run.pass(MINUTE);
  assert.deepEqual(run.sent, [0, 1, 2, 0, 1, 2]);
  assert.equal(run.error.code, "recording_incomplete");
});

test("a hanging request is cancelled before the part is sent again", async (t) => {
  const run = start(t, [small[0]], async (n, _, signal) => {
    if (n === 1) await hang(signal);
  });
  await run.pass(30_000);
  assert.equal(run.signals[0].aborted, false);
  await run.pass(500);
  assert.equal(run.signals[0].aborted, true);
  assert.deepEqual(run.sent, [0]);
  await run.pass(1_000);
  assert.deepEqual(run.sent, [0, 0]);
  assert.equal(run.state, "saved");
  assert.equal(run.most, 1);
});

test("a 4 MB part gets enough time for a 400 kbps connection", async (t) => {
  const seconds = (4 * MB * 8) / 400_000;
  const run = start(t, [new Blob([new Uint8Array(4 * MB)])], () => new Promise((r) => setTimeout(r, seconds * 1000)));
  await run.pass(2 * MINUTE);
  assert.equal(run.signals[0].aborted, false);
  assert.deepEqual(run.sent, [0]);
  assert.equal(run.state, "saved");
});

test("waits grow to 30 seconds and the upload ends within 10 minutes", async (t) => {
  const run = start(t, small, async () => {
    throw fail(503);
  });
  await run.pass(10 * MINUTE);
  assert.equal(run.state, "failed");
  const gaps = run.at.slice(1).map((at, i) => at - run.at[i]);
  assert.deepEqual(gaps.slice(0, 7), [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]);
  const sent = run.sent.length;
  await run.pass(10 * MINUTE);
  assert.equal(run.sent.length, sent);
});

test("a request still hanging at the overall end is cancelled", async (t) => {
  const run = start(t, small, (_, __, signal) => hang(signal));
  await run.pass(10 * MINUTE);
  assert.equal(run.state, "failed");
  assert.ok(run.signals.every((signal) => signal.aborted));
  assert.equal(run.most, 1);
});
