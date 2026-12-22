import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { links } from "../src/components/landing/links.ts";

test("header and footer links each lead to a landing section", () => {
  const sections = ["sections", "more-sections"].map((file) =>
    readFileSync(new URL(`../src/components/landing/${file}.tsx`, import.meta.url), "utf8")
  ).join("\n");
  assert.deepEqual(links.map(({ href }) => href), ["#how-it-works", "#features", "#scenarios", "#faq"]);
  for (const { href } of links) {
    assert.equal(sections.split(`id="${href.slice(1)}"`).length, 2);
  }
});
