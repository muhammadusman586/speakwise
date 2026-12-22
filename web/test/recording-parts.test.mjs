import assert from "node:assert/strict";
import test from "node:test";
import { splitRecording } from "../src/lib/recording-parts.ts";

const MB = 1024 * 1024;

test("a short recording stays in one part", () => {
  const parts = splitRecording(new Blob([new Uint8Array(10)], { type: "audio/webm" }));
  assert.deepEqual(parts.map(({ size, type }) => [size, type]), [[10, "audio/webm"]]);
});

test("a long recording splits under the host body limit and joins back unchanged", async () => {
  const audio = new Uint8Array(9 * MB).map((_, i) => i % 251);
  const parts = splitRecording(new Blob([audio], { type: "audio/webm" }));
  assert.deepEqual(parts.map(({ size }) => size), [4 * MB, 4 * MB, MB]);
  assert.ok(Buffer.from(await new Blob(parts).arrayBuffer()).equals(Buffer.from(audio)));
});
