import { describe, expect, it } from "vitest";
import { MAX_NUDGES_PER_CALL, SilenceWatcher, nudgeAfterSec, nudgeInstructions } from "../src/nudge.js";

function clock() {
  let t = 0;
  return { now: () => t, advance: (sec: number) => (t += sec * 1000) };
}

function silentCall(afterSec = 13) {
  const c = clock();
  const w = new SilenceWatcher(afterSec, c.now);
  const coachSpeaks = (sec = 3) => {
    w.coachStartedSpeaking();
    c.advance(sec);
    w.coachFinishedSpeaking();
  };
  const silence = (sec: number) => {
    const nudgedAt: number[] = [];
    for (let i = 0; i < sec; i++) {
      c.advance(1);
      if (w.check(true) === null) continue;
      nudgedAt.push(c.now() / 1000);
      coachSpeaks();
    }
    return nudgedAt;
  };
  const answer = () => {
    w.learnerSpoke();
    c.advance(5);
    w.learnerAnswered();
  };
  return { w, coachSpeaks, silence, answer };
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
      w.learnerAnswered();
      w.coachStartedSpeaking();
      w.coachFinishedSpeaking();
      c.advance(15);
      if (w.check(true) !== null) nudges++;
    }
    expect(nudges).toBe(MAX_NUDGES_PER_CALL);
  });

  it("does not count its own nudge as a new question", () => {
    const { coachSpeaks, silence } = silentCall();
    coachSpeaks();
    expect(silence(120)).toEqual([16]);
  });

  it("does not nudge after a slow repeat, even one pressed while the coach is speaking", () => {
    const { w, coachSpeaks, silence, answer } = silentCall();
    coachSpeaks();
    w.learnerAskedForHint();
    coachSpeaks();
    expect(silence(60)).toEqual([]);
    answer();
    w.coachStartedSpeaking();
    w.learnerAskedForHint();
    w.coachFinishedSpeaking();
    coachSpeaks();
    expect(silence(60)).toEqual([]);
  });

  it("does not nudge after a hint opened while the coach is still asking", () => {
    const { w, silence } = silentCall();
    w.coachStartedSpeaking();
    w.learnerAskedForHint();
    w.coachFinishedSpeaking();
    expect(silence(60)).toEqual([]);
  });

  it("waits the full time again after each sound without words", () => {
    const { w, coachSpeaks, silence } = silentCall();
    coachSpeaks();
    for (let i = 0; i < 3; i++) {
      expect(silence(12)).toEqual([]);
      w.learnerMadeSound();
    }
    expect(silence(12)).toEqual([]);
    expect(silence(1)).toHaveLength(1);
    w.learnerMadeSound();
    expect(silence(60)).toEqual([]);
  });

  it("stays silent once words are heard, however long the pauses are", () => {
    const { w, coachSpeaks, silence } = silentCall();
    coachSpeaks();
    w.learnerMadeSound();
    w.learnerSpoke();
    w.learnerMadeSound();
    expect(silence(60)).toEqual([]);
    w.learnerMadeSound();
    expect(silence(60)).toEqual([]);
  });

  it("does not take a noise, typing or a coach turn in two parts for a new question", () => {
    const { w, coachSpeaks, silence } = silentCall();
    coachSpeaks();
    coachSpeaks();
    expect(silence(30)).toHaveLength(1);
    w.learnerSpoke();
    coachSpeaks();
    coachSpeaks();
    expect(silence(60)).toEqual([]);
  });

  it("does not start a new question when the answer lands while the nudge is still playing", () => {
    const { w, silence, coachSpeaks } = silentCall();
    coachSpeaks();
    expect(silence(15)).toHaveLength(1);
    w.coachStartedSpeaking();
    w.learnerAnswered();
    w.coachFinishedSpeaking();
    expect(silence(60)).toEqual([]);
    coachSpeaks();
    expect(silence(60)).toHaveLength(1);
  });

  it("can nudge again on the next question, up to the limit", () => {
    const { coachSpeaks, silence, answer } = silentCall();
    const perQuestion = Array.from({ length: 5 }, () => {
      answer();
      coachSpeaks();
      return silence(60).length;
    });
    expect(perQuestion).toEqual([1, 1, 1, 0, 0]);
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
