/** One recognised word with how sure the speech-to-text engine was (0..1). */
export interface Word {
  word: string;
  start: number;
  end: number;
  confidence?: number;
}

/** A finished turn in the API's transcript format. Times are seconds from the start of the call. */
export interface Segment {
  speaker: "user" | "agent";
  text: string;
  start: number;
  end: number;
  words?: Word[];
}

/** A word as the speech-to-text stream reports it. Its clock may differ from ours, so only gaps between words are used. */
export interface RawWord {
  text: string;
  startTime?: number;
  endTime?: number;
  confidence?: number;
}

/**
 * Collects words from final transcripts until the user's turn is committed, then hands them over.
 * Turns are committed in order, so everything collected since the last take() belongs to this turn.
 */
export class WordBuffer {
  private words: RawWord[] = [];
  add(words: readonly RawWord[]) {
    this.words.push(...words.filter((w) => w.text?.trim()));
  }
  take(): RawWord[] {
    const out = this.words;
    this.words = [];
    return out;
  }
}

/** Places raw words on the segment's timeline, keeping the gaps between them. */
export function attachWords(segment: Segment, raw: RawWord[]): Segment {
  const timed = raw.filter((w) => typeof w.startTime === "number" && typeof w.endTime === "number");
  if (!timed.length) return segment;
  const base = timed[0]!.startTime!;
  const words: Word[] = timed.slice(0, 2000).map((w) => ({
    word: w.text.trim(),
    start: round(segment.start + Math.max(0, w.startTime! - base)),
    end: round(segment.start + Math.max(0, w.endTime! - base)),
    ...(typeof w.confidence === "number" ? { confidence: Math.min(1, Math.max(0, w.confidence)) } : {}),
  }));
  return { ...segment, words };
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
