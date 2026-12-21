import { describe, expect, it } from "vitest";
import { wrapUpAtSec, wrapUpInstructions } from "../src/drill.js";

describe("daily drill", () => {
  it("starts the goodbye shortly before the limit", () => {
    expect(wrapUpAtSec(180)).toBe(165);
    expect(wrapUpAtSec(20)).toBe(30);
  });

  it("names the focus and asks no more questions", () => {
    const text = wrapUpInstructions("Pause instead of saying um.");
    expect(text).toContain("Pause instead of saying um.");
    expect(text).toMatch(/Do not ask another question/);
    expect(wrapUpInstructions(null)).not.toContain("(");
  });
});
