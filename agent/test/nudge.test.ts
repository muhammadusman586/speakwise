import { describe, expect, it } from "vitest";
import { MAX_NUDGES_PER_CALL, SilenceWatcher, nudgeAfterSec, nudgeInstructions } from "../src/nudge.js";

function clock() {
  let t = 0;
  return { now: () => t, advance: (sec: number) => (t += sec * 1000) };
}

describe("SilenceWatcher", () => {
  it("nudges once the learner stays silent after a question", () => {
    const c = clock();
    const w = new SilenceWatcher(12, c.now);
    w.coachStartedSpeaking();
    w.coachFinishedSpeaking();
    c.advance(11);
    expect(w.check(true)).toBeNull();
    c.advance(2);
    expect(w.check(true)).toBe(13);
  });

  it("nudges only once per question", () => {
    const c = clock();
    const w = new SilenceWatcher(10, c.now);
    w.coachFinishedSpeaking();
    c.advance(10);
    expect(w.check(true)).toBe(10);
    c.advance(30);
    expect(w.check(true)).toBeNull();
  });

  it("never nudges once the learner starts answering", () => {
    const c = clock();
    const w = new SilenceWatcher(10, c.now);
    w.coachFinishedSpeaking();
    c.advance(5);
    w.learnerSpoke();
    c.advance(60);
    expect(w.check(true)).toBeNull();
  });

  it("does not nudge while the coach is talking or can't speak", () => {
    const c = clock();
    const w = new SilenceWatcher(10, c.now);
    expect((c.advance(60), w.check(true))).toBeNull(); // no question asked yet
    w.coachFinishedSpeaking();
    c.advance(20);
    expect(w.check(false)).toBeNull();
    w.coachStartedSpeaking();
    expect(w.check(true)).toBeNull();
  });

  it("skips the question when the learner already opened a hint", () => {
    const c = clock();
    const w = new SilenceWatcher(10, c.now);
    w.coachFinishedSpeaking();
    c.advance(4);
    w.learnerAskedForHint();
    c.advance(60);
    expect(w.check(true)).toBeNull();
  });

  it(`stops after ${MAX_NUDGES_PER_CALL} nudges in one call`, () => {
    const c = clock();
    const w = new SilenceWatcher(10, c.now);
    let nudges = 0;
    for (let i = 0; i < 6; i++) {
      w.coachFinishedSpeaking();
      c.advance(15);
      if (w.check(true) !== null) nudges++;
    }
    expect(nudges).toBe(MAX_NUDGES_PER_CALL);
  });
});

describe("nudge wording", () => {
  it("gives beginners more time to think", () => {
    expect(nudgeAfterSec("A2")).toBeGreaterThan(nudgeAfterSec("C1"));
    expect(nudgeAfterSec(null)).toBe(13);
  });

  it("quotes the on-screen starter when there is one", () => {
    expect(nudgeInstructions(14, "One project I'm proud of is")).toContain('"One project I\'m proud of is"');
    expect(nudgeInstructions(14, null)).toContain("simpler words");
  });
});
