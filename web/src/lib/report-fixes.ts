import type { LanguageAnalysis, NotebookItem, TranscriptSegment } from "./api";

export interface ReportFix {
  kind: "grammar" | "answer" | "words";
  original: string;
  corrected: string;
  reason: string;
  question?: string;
}

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, " ").trim();
}

function key(kind: string, text: string) {
  return kind + ":" + normalize(text);
}

export function reportFixes(language: LanguageAnalysis, notebook: NotebookItem[]): ReportFix[] {
  const fixes: ReportFix[] = [
    ...language.corrections.map(({ original, corrected, explanation }) =>
      ({ kind: "grammar" as const, original, corrected, reason: explanation })),
    ...language.betterAnswers.map(({ original, improved, question, why }) =>
      ({ kind: "answer" as const, original, corrected: improved, question, reason: why })),
    ...language.wordUpgrades.map(({ original, better, example }) =>
      ({ kind: "words" as const, original, corrected: better, reason: example })),
  ];
  const counts = new Map(notebook.map((item) => [key(item.kind, item.corrected), item.count]));
  const calls = (fix: ReportFix) => counts.get(key(fix.kind, fix.corrected)) ?? 1;
  return fixes.sort((a, b) => calls(b) - calls(a));
}

export function highlightSentence(transcript: TranscriptSegment[]) {
  const sentences = transcript
    .filter((s) => s.speaker === "user")
    .flatMap((s) => s.text.trim().split(/(?<=[.!?])\s+/))
    .filter(Boolean);
  const clear = sentences.filter((s) => !/\b(um+|uh+|erm+)\b/i.test(s) && s.length <= 180);
  return (clear.length ? clear : sentences).sort((a, b) => b.length - a.length)[0];
}

export function retryQuestion(fix: ReportFix, transcript: TranscriptSegment[]) {
  const phrase = normalize(fix.original);
  const turns: { speaker: TranscriptSegment["speaker"]; text: string }[] = [];
  for (const { speaker, text } of transcript) {
    if (!text.trim()) continue;
    const previous = turns.at(-1);
    if (previous?.speaker === speaker) previous.text += " " + text.trim();
    else turns.push({ speaker, text: text.trim() });
  }

  const matches = new Set<string>();
  for (const [i, turn] of turns.entries()) {
    if (turn.speaker !== "user" || !i || !phrase) continue;
    if (` ${normalize(turn.text)} `.includes(` ${phrase} `)) matches.add(turns[i - 1].text);
  }
  if (matches.size === 1) return [...matches][0];
  return fix.question?.trim() || null;
}
