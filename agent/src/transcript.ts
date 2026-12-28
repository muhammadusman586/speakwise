import { failureStatus, retryWrite } from "./retry.js";

export interface Word {
  word: string;
  start: number;
  end: number;
  confidence?: number;
}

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
  startedSpeakingAt?: number;
  stoppedSpeakingAt?: number;
  createdAt: number;
}

const EST_WORDS_PER_SEC = 2.5;
const round = (n: number) => Math.round(n * 100) / 100;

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

export interface AppendResult {
  transcriptSegments: number;
  appended?: boolean;
}

export class TranscriptUploader {
  private queue: Promise<void> = Promise.resolve();
  public sent = 0;
  public failed = 0;

  constructor(
    private readonly send: (segments: Segment[], expectedCount?: number) => Promise<AppendResult | void>,
    private readonly onError: (status?: number) => void = () => {},
    private expectedCount?: number,
    private readonly signal?: AbortSignal,
  ) {}

  private async save(segment: Segment) {
    this.signal?.throwIfAborted();
    if (this.expectedCount === undefined) return this.send([segment]);
    for (let position = 0; position < 2; position++) {
      const count = this.expectedCount;
      const saved = await retryWrite(async (attempt) => {
        const result = await this.send([segment], count);
        if (!result || !Number.isSafeInteger(result.transcriptSegments) || result.transcriptSegments <= count) throw new Error("Missing transcript count");
        return { ...result, replay: attempt > 0 };
      }, this.signal);
      this.expectedCount = saved.transcriptSegments;
      if (saved.appended !== false || saved.replay) return;
    }
    throw new Error("Transcript position changed twice");
  }

  push(segment: Segment) {
    this.queue = this.queue.then(async () => {
      try {
        await this.save(segment);
        this.sent++;
      } catch (err) {
        this.failed++;
        this.onError(failureStatus(err));
      }
    });
  }

  flush() {
    return this.queue;
  }
}

/** Back-to-back user turns closer than this (or overlapping) are one answer the speech detector split. */
const MERGE_GAP_SEC = 1.5;

/**
 * Holds each user turn until the next turn arrives. If the learner paused mid-answer, the voice pipeline can
 * commit it as two turns, and the first one's end time runs to the end of the whole answer. Joining them keeps
 * one answer as one segment, with times that don't overlap.
 */
export class TurnMerger {
  private pending: { segment: Segment; raw: RawWord[] } | null = null;

  constructor(private readonly emit: (segment: Segment) => void) {}

  push(segment: Segment, raw: RawWord[] = []) {
    const held = this.pending;
    if (segment.speaker === "user" && held && segment.start - held.segment.end < MERGE_GAP_SEC) {
      const s = held.segment;
      this.pending = {
        segment: { ...s, text: `${s.text} ${segment.text}`, start: Math.min(s.start, segment.start), end: Math.max(s.end, segment.end) },
        raw: [...held.raw, ...raw],
      };
      return;
    }
    this.flush();
    if (segment.speaker === "user") this.pending = { segment, raw };
    else this.emit(segment);
  }

  /** Sends the held user turn, if any. Call before the call ends. */
  flush() {
    const held = this.pending;
    this.pending = null;
    if (held) this.emit(attachWords(held.segment, held.raw));
  }
}
