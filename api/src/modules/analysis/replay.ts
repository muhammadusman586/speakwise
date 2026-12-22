import { FILLER_PHRASES, fillerLikes, HEDGE_PHRASES, LONG_PAUSE_SEC, normalise } from "./metrics.js";
import type { Report, TranscriptSegment, Word } from "./types.js";

export type MarkerKind = "filler" | "hedge" | "pause" | "slow-start" | "fast" | "grammar" | "strong";

/** One moment on the call replay timeline. Times are seconds from the start of the call. */
export interface ReplayMarker {
  kind: MarkerKind;
  at: number;
  end?: number;
  label: string;
  detail?: string;
}

/** Faster than this, a single answer is hard to follow. */
export const FAST_WPM = 175;
const MIN_WORDS_FOR_PACE = 8;
const MIN_WORDS_FOR_STRONG = 14;
const MAX_STRONG = 3;
const MAX_MARKERS = 80;

const round = (n: number) => Math.round(n * 100) / 100;
const words = (text: string) => normalise(text).match(/[a-z0-9']+/g) ?? [];

function phraseHits(text: string, phrases: string[]): string[] {
  const t = normalise(text);
  const hits: { at: number; p: string }[] = [];
  for (const p of phrases) {
    const re = new RegExp(`(?<![a-z'])${p.replace(/ /g, "\\s+")}(?![a-z'])`, "g");
    for (const m of t.matchAll(re)) hits.push({ at: m.index ?? 0, p });
  }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.p);
}

/** Finds when a phrase was said, using word timings when we have them. */
function timeOf(segment: TranscriptSegment, phrase: string, nth: number): number {
  const timed: Word[] = segment.words ?? [];
  const first = phrase.split(" ")[0]!;
  let seen = 0;
  for (const w of timed) {
    if (normalise(w.word).replace(/[^a-z']/g, "") !== first) continue;
    if (seen++ === nth) return w.start;
  }
  return segment.start;
}

/** Where the learner said `phrase` in the call, if anywhere. */
function findSegment(user: TranscriptSegment[], phrase: string): TranscriptSegment | undefined {
  const needle = words(phrase).join(" ");
  if (!needle) return undefined;
  return user.find((s) => words(s.text).join(" ").includes(needle));
}

/**
 * The moments worth hearing again: fillers, hedges, long pauses, rushed answers,
 * grammar slips the coach found, and the learner's best answers.
 */
export function buildMarkers(segments: TranscriptSegment[], report: Report | null): ReplayMarker[] {
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const user = sorted.filter((s) => s.speaker === "user");
  const out: ReplayMarker[] = [];
  const strong: { seg: TranscriptSegment; n: number }[] = [];

  for (const [i, s] of sorted.entries()) {
    if (s.speaker !== "user") continue;

    const prev = sorted[i - 1];
    if (prev?.speaker === "agent" && s.start - prev.end > LONG_PAUSE_SEC) {
      const gap = s.start - prev.end;
      out.push({ kind: "slow-start", at: round(prev.end), end: round(s.start), label: "Slow start", detail: `${gap.toFixed(1)}s before you began answering` });
    }

    let longPause = false;
    const timed = s.words ?? [];
    for (let j = 1; j < timed.length; j++) {
      const gap = timed[j]!.start - timed[j - 1]!.end;
      if (gap > LONG_PAUSE_SEC) {
        longPause = true;
        out.push({ kind: "pause", at: round(timed[j - 1]!.end), end: round(timed[j]!.start), label: "Long pause", detail: `${gap.toFixed(1)}s mid-answer` });
      }
    }

    const fillers = phraseHits(s.text, FILLER_PHRASES);
    const seenFiller: Record<string, number> = {};
    for (const f of fillers) {
      const nth = (seenFiller[f] = (seenFiller[f] ?? -1) + 1);
      out.push({ kind: "filler", at: round(timeOf(s, f, nth)), label: `"${f}"`, detail: "Filler word" });
    }
    const likes = fillerLikes(s.text);
    for (const nth of likes) {
      out.push({ kind: "filler", at: round(timeOf(s, "like", nth)), label: '"like"', detail: "Filler word" });
    }
    const hedges = phraseHits(s.text, HEDGE_PHRASES);
    const seenHedge: Record<string, number> = {};
    for (const h of hedges) {
      const nth = (seenHedge[h] = (seenHedge[h] ?? -1) + 1);
      out.push({ kind: "hedge", at: round(timeOf(s, h, nth)), label: `"${h}"`, detail: "Unsure words: say it more directly" });
    }

    const n = words(s.text).length;
    const dur = s.end - s.start;
    const wpm = dur > 0 ? (n / dur) * 60 : 0;
    if (n >= MIN_WORDS_FOR_PACE && wpm > FAST_WPM) {
      out.push({ kind: "fast", at: round(s.start), end: round(s.end), label: "Too fast", detail: `${Math.round(wpm)} words per minute. Aim for 120–160.` });
    }
    if (n >= MIN_WORDS_FOR_STRONG && !fillers.length && !likes.length && !hedges.length && !longPause && wpm >= 100 && wpm <= 170) strong.push({ seg: s, n });
  }

  for (const { seg } of strong.sort((a, b) => b.n - a.n).slice(0, MAX_STRONG)) {
    out.push({ kind: "strong", at: round(seg.start), end: round(seg.end), label: "Strong answer", detail: "Clear, steady and filler-free" });
  }

  const lang = report?.language;
  if (lang?.status === "ready") {
    for (const c of lang.corrections) {
      const seg = findSegment(user, c.original);
      if (!seg) continue;
      out.push({ kind: "grammar", at: round(seg.start), end: round(seg.end), label: "Grammar", detail: `"${c.original}" → "${c.corrected}"` });
    }
  }

  return out.sort((a, b) => a.at - b.at).slice(0, MAX_MARKERS);
}
