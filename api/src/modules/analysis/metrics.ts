import type { LanguageAnalysis, PronunciationItem, Report, SkillScores, SpeechMetrics, TranscriptSegment } from "./types.js";

export const LONG_PAUSE_SEC = 2;
export const TARGET_WPM: [number, number] = [120, 160];
const UNCLEAR_CONFIDENCE = 0.6;

/** Phrases counted as fillers. "like" is handled separately because it is often a real verb. */
export const FILLER_PHRASES = ["um", "umm", "uh", "uhh", "uhm", "erm", "hmm", "ah", "basically", "literally", "you know", "i mean", "so yeah"];
export const HEDGE_PHRASES = ["i think", "maybe", "probably", "i guess", "kind of", "sort of", "i'm not sure", "i am not sure"];

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;

export function normalise(text: string) {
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

export function fillerLikes(raw: string): number[] {
  const text = normalise(raw);
  return [...text.matchAll(/(?<![a-z'])like(?![a-z'])/g)].flatMap(({ index }, nth) => {
    const before = text.slice(0, index);
    const after = text.slice(index + 4);
    const aside = /(^|[,.]\s*)$/.test(before) && /^\s*,/.test(after);
    const lead = /,\s*$/.test(before) && /^\s+(?!to\b|a\b|the\b|it\b)/.test(after);
    return aside || lead ? [nth] : [];
  });
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

function gap(kind: "response" | "segment" | "word", start: number, end: number) {
  const seconds = Math.max(0, end - start);
  return { kind, start, end, seconds, long: seconds > LONG_PAUSE_SEC };
}

export function* learnerGaps(previous: TranscriptSegment | undefined, current: TranscriptSegment) {
  if (previous) yield gap(previous.speaker === "agent" ? "response" : "segment", previous.end, current.start);
  const words = current.words ?? [];
  for (let i = 1; i < words.length; i++) yield gap("word", words[i - 1]!.end, words[i]!.start);
}

export function computeMetrics(segments: TranscriptSegment[]): SpeechMetrics {
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const user = sorted.filter((s) => s.speaker === "user");
  const texts = user.map((s) => s.text);

  const totalWords = texts.reduce((n, t) => n + countWords(t), 0);
  const speakingTimeSec = user.reduce((n, s) => n + Math.max(0, s.end - s.start), 0);
  const minutes = speakingTimeSec / 60;
  const wordsPerMinute = minutes > 0 ? Math.round(totalWords / minutes) : 0;

  const fillerBreakdown = countPhrases(texts, FILLER_PHRASES);
  const likeCount = texts.reduce((n, t) => n + fillerLikes(t).length, 0);
  if (likeCount) fillerBreakdown["like"] = likeCount;
  const fillerTotal = sum(fillerBreakdown);
  const hedgeBreakdown = countPhrases(texts, HEDGE_PHRASES);

  let longPauses = 0;
  let longestPauseSec = 0;
  let slowStarts = 0;
  const delays: number[] = [];
  for (const [i, segment] of sorted.entries()) {
    if (segment.speaker !== "user") continue;
    for (const gap of learnerGaps(sorted[i - 1], segment)) {
      if (gap.kind === "response") {
        delays.push(gap.seconds);
        if (gap.long) slowStarts++;
      } else {
        longestPauseSec = Math.max(longestPauseSec, gap.seconds);
        if (gap.long) longPauses++;
      }
    }
  }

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
  if (topFiller) tips.push({ score: s.fluency, tip: `Replace "${topFiller[0]}" with a short silent pause. You said it ${count(topFiller[1], "time")}.` });
  if (m.wordsPerMinute > TARGET_WPM[1]) tips.push({ score: s.pace, tip: `Slow down: you spoke at ${m.wordsPerMinute} words per minute. Aim for 120–160.` });
  if (m.totalWords > 0 && m.wordsPerMinute < TARGET_WPM[0]) tips.push({ score: s.pace, tip: `Speed up slightly: ${m.wordsPerMinute} words per minute. Aim for 120–160.` });
  if (m.pauses.slowStarts > 0) tips.push({ score: s.pauses, tip: `Start answers within 2 seconds. Use "That's a good question. Let me think." to buy time.` });
  if (m.pauses.longPauses > 0) tips.push({ score: s.pauses, tip: `You had ${count(m.pauses.longPauses, "long pause")} mid-answer. Plan your first and last sentence before you speak.` });
  if (m.hedges.total > 0) tips.push({ score: s.confidence, tip: `Cut unsure words like "${Object.keys(m.hedges.breakdown)[0]}". State your point directly.` });
  if (s.clarity !== null && m.clarity.unclearWords.length) tips.push({ score: s.clarity, tip: `Say these words more clearly: ${m.clarity.unclearWords.slice(0, 5).join(", ")}.` });
  return tips.sort((a, b) => a.score - b.score).slice(0, 3).map((t) => t.tip);
}

const PRONUNCIATION_CONFIDENCE = 0.75;
const SKIP_WORDS = new Set([...FILLER_PHRASES, "like", "yeah", "okay", "ok", "the", "and", "a", "an"]);

export function findPronunciationIssues(segments: TranscriptSegment[], limit = 8): PronunciationItem[] {
  const best = new Map<string, PronunciationItem>();
  for (const s of segments) {
    if (s.speaker !== "user" || !s.words?.length) continue;
    s.words.forEach((w, i) => {
      const word = normalise(w.word).replace(/[^a-z']/g, "");
      if (word.length < 3 || SKIP_WORDS.has(word) || typeof w.confidence !== "number") return;
      if (w.confidence >= PRONUNCIATION_CONFIDENCE) return;
      const prev = best.get(word);
      if (prev && prev.confidence <= w.confidence) return;
      const context = s.words!.slice(Math.max(0, i - 4), i + 5).map((x) => x.word).join(" ");
      best.set(word, { word, confidence: round(w.confidence, 2), context });
    });
  }
  return [...best.values()].sort((a, b) => a.confidence - b.confidence).slice(0, limit);
}

export function overallOf(s: Omit<SkillScores, "overall">) {
  const measured = [s.fluency, s.pace, s.pauses, s.confidence, s.clarity, s.grammar, s.structure].filter((n): n is number => n !== null);
  return Math.round(measured.reduce((a, b) => a + b, 0) / measured.length);
}

export function buildReport(segments: TranscriptSegment[]): Report {
  const metrics = computeMetrics(segments);
  const scores = scoreMetrics(metrics);
  return {
    metrics,
    scores,
    practiseNext: practiseNext(metrics, scores),
    generatedAt: new Date().toISOString(),
    pronunciation: findPronunciationIssues(segments),
    language: null,
  };
}

export function applyLanguage(report: Report, analysis: LanguageAnalysis): Report {
  const grammar = Math.round(clamp(analysis.grammarScore));
  const structure = Math.round(clamp(analysis.structureScore));
  const partial = { ...report.scores, grammar, structure };
  const scores = { ...partial, overall: overallOf(partial) };
  const tips = [...report.practiseNext];
  const topFix = analysis.corrections[0];
  if (topFix && grammar < 80) tips.unshift(`Grammar: say "${topFix.corrected}", not "${topFix.original}". ${topFix.explanation}`);
  return {
    ...report,
    scores,
    practiseNext: tips.slice(0, 3),
    language: { status: "ready", generatedAt: new Date().toISOString(), ...analysis },
  };
}
