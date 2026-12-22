import type { LanguageAnalysis, NotebookItem, TranscriptSegment } from "./api";

export interface ReportFix {
  kind: "grammar" | "answer" | "words";
  original: string;
  corrected: string;
  reason: string;
  question?: string;
}

function key(kind: string, text: string) {
  const phrase = text.normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, " ").trim();
  return kind + ":" + phrase;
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
