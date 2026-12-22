import { describe, expect, it } from "vitest";
import { questionToRepeat, slowSpeed } from "../src/repeat.js";

const coach = (text: string) => ({ role: "assistant", text });
const learner = (text: string) => ({ role: "user", text });

describe("questionToRepeat", () => {
  it("repeats only the question", () => {
    expect(questionToRepeat([learner("I build apps."), coach("Nice work. What was the hardest part? Take your time.")])).toBe("What was the hardest part?");
  });

  it("keeps the question after the coach steps in", () => {
    expect(questionToRepeat([coach("Hi. Why this job?"), coach("No rush. You could begin with those words.")])).toBe("Why this job?");
    expect(questionToRepeat([coach("Hi there. Tell me about yourself."), coach("There is no rush.")])).toBe("Tell me about yourself.");
  });

  it("ignores questions the learner already answered", () => {
    expect(questionToRepeat([coach("Where do you work?"), learner("At a bank."), coach("Great. Describe a normal day.")])).toBe("Describe a normal day.");
  });

  it("has nothing to repeat before the coach speaks", () => {
    expect(questionToRepeat([])).toBeNull();
    expect(questionToRepeat([coach("Why?"), learner("Because.")])).toBeNull();
  });
});

describe("slowSpeed", () => {
  it("is slower than the coach but never below what the voice supports", () => {
    expect(slowSpeed(1)).toBe(0.65);
    expect(slowSpeed(0.85)).toBe(0.6);
  });
});
