/**
 * What the interviewer knows about the learner's editor in a technical interview.
 * The browser streams code and test runs; this turns them into private context
 * for each reply. Pure logic, so it is easy to test.
 */

export interface TestRun {
  passed: number;
  total: number;
  results: { passed: boolean; input: string; expected: string; actual: string; error?: string }[];
  fatalError?: string;
}

/** Longest code shown to the model, so a pasted blob can't flood the context. */
const MAX_CODE_CHARS = 6_000;

export class EditorState {
  code = "";
  cursorLine = 1;
  lastRun: TestRun | null = null;
  private lastEditMs = 0;

  constructor(
    readonly problemTitle: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Returns true when the code itself changed (not only the cursor). */
  update(code: string, cursorLine: number): boolean {
    const changed = code !== this.code;
    this.code = code.slice(0, MAX_CODE_CHARS);
    this.cursorLine = Math.max(1, Math.floor(cursorLine) || 1);
    if (changed) this.lastEditMs = this.now();
    return changed;
  }

  /** Seconds since the learner last typed, or null if they never have. */
  secondsSinceEdit(): number | null {
    return this.lastEditMs ? (this.now() - this.lastEditMs) / 1000 : null;
  }

  get lineCount() {
    return this.code ? this.code.split("\n").length : 0;
  }

  contextBlock(): string {
    const numbered = this.code.trim()
      ? this.code
          .split("\n")
          .map((line, i) => `${String(i + 1).padStart(3)}| ${line}`)
          .join("\n")
      : "(the editor is still empty)";
    return (
      `[Private context: the candidate's editor right now, for ${this.problemTitle}. The candidate did not say this.]\n` +
      `Cursor on line ${this.cursorLine}.\n${numbered}\n${describeRun(this.lastRun)}`
    );
  }
}

export function describeRun(run: TestRun | null): string {
  if (!run) return "Tests not run yet.";
  if (run.fatalError) return `Last test run could not execute: ${run.fatalError}`;
  const failures = run.results
    .filter((r) => !r.passed)
    .slice(0, 3)
    .map((r) => `  input (${r.input}) expected ${r.expected}, got ${r.error ? `an error: ${r.error}` : r.actual}`);
  return [`Last test run: ${run.passed} of ${run.total} passed.`, ...failures].join("\n");
}

/** What the interviewer is told after a test run, whoever started it. */
export function testRunInstructions(run: TestRun): string {
  if (run.fatalError) {
    return `The candidate's code could not run: ${run.fatalError}. In one or two sentences, help them find the problem with a question, without giving the fix.`;
  }
  if (run.passed === run.total) {
    return `All ${run.total} tests passed. Say well done in a few words, then ask about the time and space complexity of their solution.`;
  }
  return (
    `${run.passed} of ${run.total} tests passed. ${describeRun(run)} ` +
    "In one or two sentences, point them at the first failing case with a question, not the fix. You may highlight the line you mean."
  );
}

/** Seconds with no typing and no talking before the interviewer checks in during coding. */
export const CODING_IDLE_SEC = 45;
export const MAX_CHECK_INS = 3;

/**
 * Notices when the candidate has stopped typing and talking for a while, so the
 * interviewer can check in once instead of waiting forever. One check-in per quiet spell.
 */
export class IdleCheckIn {
  private lastActivityMs: number;
  private checkedInThisSpell = false;
  private count = 0;

  constructor(
    private readonly afterSec = CODING_IDLE_SEC,
    private readonly now: () => number = Date.now,
    private readonly max = MAX_CHECK_INS,
  ) {
    this.lastActivityMs = now();
  }

  /** Typing, talking or the interviewer speaking all reset the clock. */
  activity() {
    this.lastActivityMs = this.now();
    this.checkedInThisSpell = false;
  }

  check(canSpeakNow: boolean): number | null {
    if (this.checkedInThisSpell || this.count >= this.max || !canSpeakNow) return null;
    const idle = (this.now() - this.lastActivityMs) / 1000;
    if (idle < this.afterSec) return null;
    this.checkedInThisSpell = true;
    this.count += 1;
    return Math.round(idle);
  }
}

export function checkInInstructions(idleSec: number): string {
  return (
    `The candidate has not typed or spoken for about ${idleSec} seconds. Check in with ONE short, friendly question about what they are thinking, ` +
    "or offer the next rung of the hint ladder as a question. Do not ask if they are still there and do not give the solution."
  );
}
