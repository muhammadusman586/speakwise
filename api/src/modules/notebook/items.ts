import { createHash } from "node:crypto";
import type { Correction, PronunciationItem, WordUpgrade } from "../analysis/types.js";
import { getScenario } from "../scenarios/data.js";

export interface NotebookSource {
  id: string;
  scenarioId: string;
  completedAt: string;
  corrections: Correction[];
  wordUpgrades: WordUpgrade[];
  pronunciation: PronunciationItem[];
}

interface Example {
  kind: "grammar" | "words" | "pronunciation";
  original: string | null;
  corrected: string;
  detail: string;
}

interface NotebookItem extends Example {
  id: string;
  count: number;
  lastSeen: string;
  sessions: { id: string; title: string; completedAt: string }[];
}

function examples(source: NotebookSource): Example[] {
  return [
    ...source.corrections.map(({ original, corrected, explanation }) =>
      ({ kind: "grammar" as const, original, corrected, detail: explanation })),
    ...source.wordUpgrades.map(({ original, better, example }) =>
      ({ kind: "words" as const, original, corrected: better, detail: example })),
    ...source.pronunciation.map(({ word, context }) =>
      ({ kind: "pronunciation" as const, original: null, corrected: word, detail: context })),
  ];
}

// Group by the phrase to practise. Keep word boundaries and contractions intact.
function keyFor({ kind, corrected }: Example) {
  const phrase = corrected.normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ").trim();
  return phrase ? createHash("sha256").update(kind + ":" + phrase).digest("hex") : null;
}

export function buildNotebook(sources: NotebookSource[], hidden = new Set<string>()) {
  const groups = new Map<string, NotebookItem>();
  // Keep the latest example and count distinct calls, even if a report repeats a fix.
  for (const source of sources.toSorted((a, b) => b.completedAt.localeCompare(a.completedAt))) {
    const { id, scenarioId, completedAt } = source;
    const session = { id, title: getScenario(scenarioId)?.title ?? scenarioId, completedAt };
    for (const example of examples(source)) {
      const key = keyFor(example);
      if (!key || hidden.has(key)) continue;
      let item = groups.get(key);
      if (!item) {
        item = { id: key, ...example, count: 0, lastSeen: completedAt, sessions: [] };
        groups.set(key, item);
      }
      if (item.sessions.at(-1)?.id !== id) {
        item.sessions.push(session);
        item.count++;
      }
    }
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || b.lastSeen.localeCompare(a.lastSeen));
}
