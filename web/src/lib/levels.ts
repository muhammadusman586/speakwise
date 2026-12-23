import type { CefrLevel, EnglishLevel, ExplainLanguage, LevelPoint, Profile } from "./api";

export const LEVELS: { id: EnglishLevel; name: string; canDo: string; coach: string }[] = [
  {
    id: "A2",
    name: "Elementary",
    canDo: "You can talk about everyday things in short, simple sentences.",
    coach: "Speaks slowly with short, simple questions and waits longer for you to answer.",
  },
  {
    id: "B1",
    name: "Intermediate",
    canDo: "You can talk about familiar topics and your experience, with some mistakes.",
    coach: "Speaks a little slower with clear, common words and rephrases if you get stuck.",
  },
  {
    id: "B2",
    name: "Upper-intermediate",
    canDo: "You can speak with confidence on most work topics and give detailed answers.",
    coach: "Speaks at a normal pace and asks follow-ups that push for detail.",
  },
  {
    id: "C1",
    name: "Advanced",
    canDo: "You speak fluently and precisely, even on complex topics.",
    coach: "Speaks naturally, uses idioms and challenges weak answers.",
  },
];

export const levelInfo = (id: EnglishLevel) => LEVELS.find((l) => l.id === id)!;

export function levelProgress(levels: LevelPoint[], profile: Pick<Profile, "englishLevel" | "levelSource"> | null) {
  const first = levels[0];
  const last = levels.at(-1);
  if (!first || !last || profile?.levelSource === "self" || profile?.englishLevel !== last.level) return null;
  const rank = (id: EnglishLevel) => LEVELS.findIndex((l) => l.id === id);
  if (rank(last.level) <= rank(first.level)) return null;
  const days = Math.round((Date.parse(last.at) - Date.parse(first.at)) / 864e5);
  if (days < 1) return `Up from ${first.level}`;
  const [n, unit] = days < 14 ? [days, "day"] : [Math.round(days / 7), "week"];
  return `Up from ${first.level} in ${n} ${unit}${n === 1 ? "" : "s"}`;
}

export const CEFR_NAME: Record<CefrLevel, string> = {
  A1: "Beginner",
  A2: "Elementary",
  B1: "Intermediate",
  B2: "Upper-intermediate",
  C1: "Advanced",
  C2: "Proficient",
};

export const EXPLAIN_OPTIONS: { id: ExplainLanguage; label: string; sample: string }[] = [
  { id: "en", label: "English", sample: "Use 'for' with a period of time, not 'since'." },
  { id: "roman-ur", label: "Roman Urdu", sample: "Time period ke saath 'since' ki jagah 'for' use karein." },
  { id: "ur", label: "اردو (Urdu)", sample: "وقت کے دورانیے کے ساتھ 'since' کی بجائے 'for' استعمال کریں۔" },
];

export const PLACEMENT_ID = "placement";
