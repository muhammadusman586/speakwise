/** A finished turn in the API's transcript format. Times are seconds from the start of the call. */
export interface Segment {
  speaker: "user" | "agent";
  text: string;
  start: number;
  end: number;
}

export interface TurnInput {
  role: string;
  text: string | undefined;
  /** Epoch seconds, from the framework's per-turn metrics. */
  startedSpeakingAt?: number;
  stoppedSpeakingAt?: number;
  /** Epoch milliseconds when the turn was committed to the chat history. */
  createdAt: number;
}

/** Typical speaking rate, used only to estimate a start time when the framework did not record one. */
const EST_WORDS_PER_SEC = 2.5;
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Turns a committed chat message into a transcript segment relative to `callStartMs`.
 * Returns null for system/tool messages and empty text.
 */
export function toSegment(turn: TurnInput, callStartMs: number): Segment | null {
  if (turn.role !== "user" && turn.role !== "assistant") return null;
  const text = turn.text?.trim();
  if (!text) return null;

  const callStart = callStartMs / 1000;
  const end = turn.stoppedSpeakingAt ?? turn.createdAt / 1000;
  const words = text.split(/\s+/).length;
  const start = turn.startedSpeakingAt ?? end - words / EST_WORDS_PER_SEC;

  const s = Math.max(0, start - callStart);
  const e = Math.max(s, end - callStart);
  return { speaker: turn.role === "user" ? "user" : "agent", text, start: round(s), end: round(e) };
}

/** Sends segments to the API one batch at a time, in order, without blocking the conversation. */
export class TranscriptUploader {
  private queue: Promise<void> = Promise.resolve();
  public sent = 0;
  public failed = 0;

  constructor(
    private readonly send: (segments: Segment[]) => Promise<unknown>,
    private readonly onError: (err: unknown) => void = () => {},
  ) {}

  push(segment: Segment) {
    this.queue = this.queue.then(async () => {
      try {
        await this.send([segment]);
        this.sent++;
      } catch (err) {
        this.failed++;
        this.onError(err);
      }
    });
  }

  /** Resolves once every pushed segment has been attempted. */
  flush() {
    return this.queue;
  }
}
