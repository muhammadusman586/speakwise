import type { Session } from "../sessions/store.js";
import { ENGLISH_LEVELS, toEnglishLevel, type EnglishLevel } from "./levels.js";

export const MIN_WORDS_FOR_LEVEL = 60;

export interface LevelPoint {
  level: EnglishLevel;
  at: string;
}

type LevelSession = Pick<Session, "scenarioId" | "completedAt" | "report">;

export function levelHistory(sessions: LevelSession[]): LevelPoint[] {
  const points: LevelPoint[] = [];
  let current = -1;
  let previous = 0;

  const done = sessions
    .filter((s) => s.completedAt)
    .sort((a, b) => a.completedAt!.localeCompare(b.completedAt!));

  for (const { scenarioId, completedAt, report } of done) {
    if (report?.language?.status !== "ready") continue;
    const isCheck = scenarioId === "placement";
    if (!isCheck && report.metrics.totalWords < MIN_WORDS_FOR_LEVEL) continue;

    const measured = ENGLISH_LEVELS.indexOf(toEnglishLevel(report.language.level));
    const gap = current < 0 ? 0 : measured - current;
    let next = current;
    if (isCheck || current < 0) next = measured;
    else if (gap > 0 && previous > 0) next = current + Math.min(gap, previous);
    else if (gap < 0 && previous < 0) next = current + Math.max(gap, previous);

    previous = isCheck || next !== current ? 0 : gap;
    if (next !== current) points.push({ level: ENGLISH_LEVELS[next]!, at: completedAt! });
    current = next;
  }
  return points;
}
