import { expect, it } from "vitest";
import { firstAnswer } from "../src/modules/sessions/comparison.js";

const question = "Hi, I'm Ayesha. Where are you from?";
const opening = { speaker: "agent", text: "HI I’m Ayesha   where are you from", start: 1, end: 3 } as const;
const answer = { speaker: "user", text: "Um, I grew up in Lahore with my family.", start: 4, end: 10 } as const;

it("ignores early speech and stops at the first interruption", () => {
  expect(firstAnswer(question, [
    { ...answer, start: 0, end: 1 }, opening,
    { ...answer, text: "Um, I grew up", end: 7 },
    { ...answer, text: "in Lahore with my family.", start: 8, end: 11 },
    { ...opening, start: 11, end: 12 },
    { ...answer, start: 13, end: 20 },
  ])).toEqual({ start: 4, end: 11, text: answer.text, fillersPerMinute: 10 });
});

it("does not search past a different opening or a short interrupted answer", () => {
  expect(firstAnswer(question, [{ ...opening, text: "Welcome back!" }, opening, answer])).toBeNull();
  expect(firstAnswer(question, [opening, { ...answer, text: "I grew up in Lahore with family." }, opening, answer])).toBeNull();
  expect(firstAnswer(question, [answer])).toBeNull();
  expect(firstAnswer(question, [opening, opening, answer])).toBeNull();
});

it("caps playback at a minute and measures the entire answer", () => {
  expect(firstAnswer(question, [opening, { ...answer, end: 124 }])).toMatchObject({ end: 64, fillersPerMinute: 0.5 });
});
