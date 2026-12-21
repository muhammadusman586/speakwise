/** The daily drill: a timed three-minute call on one focus. Pure helpers, easy to test. */

/** Seconds of call time left for the goodbye. */
const WRAP_UP_LEAD_SEC = 15;

/** When to start wrapping up, so the goodbye ends close to the limit. */
export function wrapUpAtSec(limitSec: number): number {
  return Math.max(30, limitSec - WRAP_UP_LEAD_SEC);
}

export function wrapUpInstructions(focus: string | null | undefined): string {
  return (
    "Time is up for today's drill. In at most two short sentences: name one thing they did well on today's focus" +
    (focus ? ` (${focus})` : "") +
    ", then say their report is ready and goodbye. Do not ask another question."
  );
}
