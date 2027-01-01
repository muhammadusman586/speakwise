/**
 * Notices when the learner freezes after a question, so the coach can help
 * instead of waiting in silence. Pure logic with an injected clock, so it is easy to test.
 */

/** Seconds of silence after the coach's question before it steps in, by English level. */
const NUDGE_AFTER_SEC: Record<string, number> = { A2: 15, B1: 13, B2: 11, C1: 10 };
const DEFAULT_NUDGE_AFTER_SEC = 13;

/** Unprompted nudges allowed in one call, so the coach never nags. */
export const MAX_NUDGES_PER_CALL = 3;

export function nudgeAfterSec(englishLevel: string | null | undefined): number {
  return (englishLevel && NUDGE_AFTER_SEC[englishLevel]) || DEFAULT_NUDGE_AFTER_SEC;
}

export class SilenceWatcher {
  private lastActivityMs: number;
  /** True once the coach has asked something and the learner hasn't replied yet. */
  private waitingForAnswer = false;
  private nudgedThisQuestion = false;
  private answered = false;
  private nudges = 0;

  constructor(
    private readonly afterSec: number,
    private readonly now: () => number = Date.now,
    private readonly maxNudges = MAX_NUDGES_PER_CALL,
  ) {
    this.lastActivityMs = now();
  }

  get nudgesUsed() {
    return this.nudges;
  }

  /** The coach finished speaking: the silence clock starts now. */
  coachFinishedSpeaking() {
    this.lastActivityMs = this.now();
    this.waitingForAnswer = true;
  }

  /** The coach started speaking, so nobody is waiting on the learner. */
  coachStartedSpeaking() {
    this.waitingForAnswer = false;
    if (this.answered) this.nudgedThisQuestion = false;
    this.answered = false;
  }

  learnerAnswered() {
    this.answered = true;
  }

  get quietSince() {
    return this.waitingForAnswer ? this.lastActivityMs : null;
  }

  learnerMadeSound() {
    this.lastActivityMs = this.now();
  }

  /** The learner started talking: they are not stuck. */
  learnerSpoke() {
    this.lastActivityMs = this.now();
    this.waitingForAnswer = false;
  }

  /** The learner opened a hint themselves, which counts as this question's help. */
  learnerAskedForHint() {
    this.lastActivityMs = this.now();
    this.nudgedThisQuestion = true;
  }

  /**
   * Call every few seconds. Returns the seconds of silence when the coach should
   * step in now (and records the nudge), otherwise null.
   */
  check(canSpeakNow: boolean): number | null {
    if (!this.waitingForAnswer || this.nudgedThisQuestion || this.nudges >= this.maxNudges || !canSpeakNow) return null;
    const silentSec = (this.now() - this.lastActivityMs) / 1000;
    if (silentSec < this.afterSec) return null;
    this.nudgedThisQuestion = true;
    this.nudges += 1;
    return Math.round(silentSec);
  }
}

/** What the coach is told to say when it steps in. Kept here so tests can check the wording. */
export function nudgeInstructions(silentSec: number, starter: string | null): string {
  const base =
    `The learner has been silent for about ${silentSec} seconds since your last question and may be stuck. ` +
    "Help them in ONE short, warm sentence, in role. Do not ask if they are still there, do not lecture, and do not correct anything.";
  return starter
    ? `${base} A sentence starter is now shown on their screen: "${starter}". Say there's no rush and that they could begin with those words.`
    : `${base} Ask your last question again in simpler words, or offer one small example of what they could talk about.`;
}

/** Private context for the coach after the learner opened a hint themselves. */
export function hintSeenNote(starter: string): string {
  return (
    `[Private context, not said by the learner] The learner pressed "I'm stuck" and saw this sentence starter on screen: "${starter}". ` +
    "If they use it, carry on naturally. Do not mention the hint."
  );
}
