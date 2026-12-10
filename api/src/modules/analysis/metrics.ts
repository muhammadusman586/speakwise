import type { Report, SkillScores, SpeechMetrics, TranscriptSegment } from "./types.js";

export const LONG_PAUSE_SEC = 2;
export const TARGET_WPM: [number, number] = [120, 160];
const UNCLEAR_CONFIDENCE = 0.6;

/** Phrases counted as fillers. "like" is handled separately because it is often a real verb. */
const FILLER_PHRASES = ["um", "umm", "uh", "uhh", "uhm", "erm", "hmm", "ah", "basically", "literally", "you know", "i mean", "so yeah"];
const HEDGE_PHRASES = ["i think", "maybe", "probably", "i guess", "kind of", "sort of", "i'm not sure", "i am not sure"];

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;

function normalise(text: string) {
  return text.toLowerCase().replace(/[’‘]/g, "'");
}

function countWords(text: string) {
  return normalise(text).match(/[a-z0-9']+/g)?.length ?? 0;
}

function countPhrases(texts: string[], phrases: string[]) {
  const breakdown: Record<string, number> = {};
  for (const raw of texts) {
    const text = normalise(raw);
    for (const p of phrases) {
      const re = new RegExp(`(?<![a-z'])${p.replace(/ /g, "\\s+")}(?![a-z'])`, "g");
      const n = text.match(re)?.length ?? 0;
      if (n) breakdown[p] = (breakdown[p] ?? 0) + n;
    }
  }
  return breakdown;
}

/** Counts filler "like": set off by a comma or pause ("it was, like, hard" / "like, I said"). */
function countFillerLike(texts: string[]) {
  let n = 0;
  for (const raw of texts) {
    const text = normalise(raw);
    n += text.match(/(^|[,.]\s*)like\s*,/g)?.length ?? 0;
    n += text.match(/,\s*like\s+(?!to\b|a\b|the\b|it\b)/g)?.length ?? 0;
  }
  return n;
}

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

export function computeMetrics(segments: TranscriptSegment[]): SpeechMetrics {
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const user = sorted.filter((s) => s.speaker === "user");
  const texts = user.map((s) => s.text);

  const totalWords = texts.reduce((n, t) => n + countWords(t), 0);
  const speakingTimeSec = user.reduce((n, s) => n + Math.max(0, s.end - s.start), 0);
  const minutes = speakingTimeSec / 60;
  const wordsPerMinute = minutes > 0 ? Math.round(totalWords / minutes) : 0;

  const fillerBreakdown = countPhrases(texts, FILLER_PHRASES);
  const likeCount = countFillerLike(texts);
  if (likeCount) fillerBreakdown["like"] = likeCount;
  const fillerTotal = sum(fillerBreakdown);
  const hedgeBreakdown = countPhrases(texts, HEDGE_PHRASES);

  // Pauses inside a user's turn (needs word timings) and between back-to-back user segments.
  let longPauses = 0;
  let longestPauseSec = 0;
  const notePause = (gap: number) => {
    if (gap > LONG_PAUSE_SEC) longPauses++;
    longestPauseSec = Math.max(longestPauseSec, gap);
  };
  for (const s of user) {
    const words = s.words ?? [];
    for (let i = 1; i < words.length; i++) notePause(words[i]!.start - words[i - 1]!.end);
  }

  // Response delay: time from the end of the agent's turn to the start of the user's answer.
  const delays: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!;
    const cur = sorted[i]!;
    if (cur.speaker !== "user") continue;
    const gap = Math.max(0, cur.start - prev.end);
    if (prev.speaker === "agent") delays.push(gap);
    else notePause(gap);
  }
  const slowStarts = delays.filter((d) => d > LONG_PAUSE_SEC).length;

  const allWords = user.flatMap((s) => s.words ?? []).filter((w) => typeof w.confidence === "number");
  const avgConfidence = allWords.length ? allWords.reduce((n, w) => n + w.confidence!, 0) / allWords.length : null;
  const unclearWords = [...new Set(allWords.filter((w) => w.confidence! < UNCLEAR_CONFIDENCE).map((w) => w.word.toLowerCase()))];

  return {
    totalWords,
    speakingTimeSec: round(speakingTimeSec),
    wordsPerMinute,
    fillers: { total: fillerTotal, perMinute: minutes > 0 ? round(fillerTotal / minutes) : 0, breakdown: fillerBreakdown },
    hedges: { total: sum(hedgeBreakdown), breakdown: hedgeBreakdown },
    pauses: {
      longPauses,
      longestPauseSec: round(longestPauseSec),
      slowStarts,
      avgResponseDelaySec: delays.length ? round(delays.reduce((a, b) => a + b, 0) / delays.length) : null,
    },
    clarity: { avgConfidence: avgConfidence === null ? null : round(avgConfidence, 2), unclearWords: unclearWords.slice(0, 20) },
  };
}

export function scoreMetrics(m: SpeechMetrics): SkillScores {
  const minutes = Math.max(m.speakingTimeSec / 60, 0.5);
  const [lo, hi] = TARGET_WPM;
  const paceDistance = m.wordsPerMinute < lo ? lo - m.wordsPerMinute : m.wordsPerMinute > hi ? m.wordsPerMinute - hi : 0;

  const fluency = Math.round(clamp(100 - m.fillers.perMinute * 12));
  const pace = m.totalWords === 0 ? 0 : Math.round(clamp(100 - paceDistance * 1.5));
  const pauses = Math.round(clamp(100 - ((m.pauses.longPauses + m.pauses.slowStarts) / minutes) * 25));
  const clarity = m.clarity.avgConfidence === null ? null : Math.round(clamp(((m.clarity.avgConfidence - 0.6) / 0.4) * 100));
  const confidence = Math.round(clamp(100 - (m.hedges.total / minutes) * 15));

  const measured = [fluency, pace, pauses, confidence, ...(clarity === null ? [] : [clarity])];
  const overall = Math.round(measured.reduce((a, b) => a + b, 0) / measured.length);
  return { fluency, pace, pauses, clarity, confidence, grammar: null, structure: null, overall };
}

export function practiseNext(m: SpeechMetrics, s: SkillScores): string[] {
  const tips: { score: number; tip: string }[] = [];
  const topFiller = Object.entries(m.fillers.breakdown).sort((a, b) => b[1] - a[1])[0];
  if (topFiller) tips.push({ score: s.fluency, tip: `Replace "${topFiller[0]}" with a short silent pause. You said it ${topFiller[1]} time(s).` });
  if (m.wordsPerMinute > TARGET_WPM[1]) tips.push({ score: s.pace, tip: `Slow down: you spoke at ${m.wordsPerMinute} words per minute. Aim for 120–160.` });
  if (m.totalWords > 0 && m.wordsPerMinute < TARGET_WPM[0]) tips.push({ score: s.pace, tip: `Speed up slightly: ${m.wordsPerMinute} words per minute. Aim for 120–160.` });
  if (m.pauses.slowStarts > 0) tips.push({ score: s.pauses, tip: `Start answers within 2 seconds. Use "That's a good question. Let me think." to buy time.` });
  if (m.pauses.longPauses > 0) tips.push({ score: s.pauses, tip: `You had ${m.pauses.longPauses} long pause(s) mid-answer. Plan your first and last sentence before you speak.` });
  if (m.hedges.total > 0) tips.push({ score: s.confidence, tip: `Cut hedges like "${Object.keys(m.hedges.breakdown)[0]}". State your point directly.` });
  if (s.clarity !== null && m.clarity.unclearWords.length) tips.push({ score: s.clarity, tip: `Say these words more clearly: ${m.clarity.unclearWords.slice(0, 5).join(", ")}.` });
  return tips.sort((a, b) => a.score - b.score).slice(0, 3).map((t) => t.tip);
}

export function buildReport(segments: TranscriptSegment[]): Report {
  const metrics = computeMetrics(segments);
  const scores = scoreMetrics(metrics);
  return { metrics, scores, practiseNext: practiseNext(metrics, scores), generatedAt: new Date().toISOString() };
}
