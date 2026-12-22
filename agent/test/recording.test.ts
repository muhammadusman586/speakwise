import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it.each(["main.ts", "mentor/session.ts"])("%s keeps no copy of the call in LiveKit Cloud", (file) => {
  const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const starts = source.match(/session\.start\([^;]*;/g) ?? [];
  expect(starts).toHaveLength(1);
  expect(starts[0]).toContain("record: false");
});
