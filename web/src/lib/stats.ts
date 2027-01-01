import type { PracticeSession, Report } from "@/lib/api";

export type SkillKey = "fluency" | "pace" | "pauses" | "confidence" | "clarity" | "grammar" | "structure";

export const SKILLS: { key: SkillKey; label: string; hint: string }[] = [
  { key: "fluency", label: "Fluency", hint: "Fewer filler words" },
  { key: "pace", label: "Pace", hint: "120–160 words per minute" },
  { key: "pauses", label: "Pauses", hint: "Few long silences" },
  { key: "confidence", label: "Confidence", hint: "Little hedging" },
  { key: "clarity", label: "Clarity", hint: "Clearly heard words" },
  { key: "grammar", label: "Grammar", hint: "Correct sentences" },
  { key: "structure", label: "Structure", hint: "Clear, organised answers" },
];

export const isScored = (s: PracticeSession): s is ScoredSession => s.status === "completed" && !!s.report;

export type ScoredSession = PracticeSession & { report: Report };

export function focusSkill(scores: Report["scores"]) {
  const scored = SKILLS.filter((k) => typeof scores[k.key] === "number");
  if (scored.length < 2) return null;
  return scored.reduce((low, k) => (scores[k.key]! <= scores[low.key]! ? k : low));
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function dashboardStats(sessions: PracticeSession[], timeZone: string, now = new Date()) {
  const calendar = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });
  const dayNumber = (d: Date) => Date.parse(calendar.format(d)) / 864e5;
  const today = dayNumber(now);
  const scored = sessions
    .filter(isScored)
    .sort((a, b) => +new Date(a.completedAt ?? a.createdAt) - +new Date(b.completedAt ?? b.createdAt));

  const overall = scored.map((s) => s.report.scores.overall);
  const latest = scored.at(-1) ?? null;
  const previous = latest
    ? (scored
        .slice(0, -1)
        .filter((s) => s.scenarioId === latest.scenarioId)
        .at(-1) ?? null)
    : null;

  const weekAgo = now.getTime() - 7 * 864e5;
  const thisWeek = scored.filter((s) => +new Date(s.completedAt ?? s.createdAt) >= weekAgo).length;

  const speakingSec = scored.reduce((t, s) => t + s.report.metrics.speakingTimeSec, 0);
  const fillersPerMin = mean(scored.map((s) => s.report.metrics.fillers.perMinute));
  const wpm = mean(scored.map((s) => s.report.metrics.wordsPerMinute).filter((n) => n > 0));

  // Streak: consecutive days with a finished call, counting back from today (or yesterday, so it isn't lost before today's practice).
  const days = new Set(scored.map((s) => dayNumber(new Date(s.completedAt ?? s.createdAt))));
  let streak = 0;
  let day = days.has(today) ? today : today - 1;
  while (days.has(day)) {
    streak++;
    day--;
  }

  const skills = SKILLS.map((k) => {
    const values = scored.map((s) => s.report.scores[k.key]).filter((n): n is number => typeof n === "number");
    const avg = mean(values);
    const last = latest?.report.scores[k.key];
    const prev = previous?.report.scores[k.key];
    return {
      ...k,
      avg: avg === null ? null : Math.round(avg),
      change: typeof last === "number" && typeof prev === "number" ? last - prev : null,
    };
  });
  const focus = latest ? focusSkill(latest.report.scores) : null;

  const fillerCounts = new Map<string, number>();
  for (const s of scored)
    for (const [word, n] of Object.entries(s.report.metrics.fillers.breakdown))
      fillerCounts.set(word, (fillerCounts.get(word) ?? 0) + n);
  const topFillers = [...fillerCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const trend = scored.slice(-12).map((s, i, arr) => ({
    label: new Date(s.completedAt ?? s.createdAt).toLocaleDateString("en-PK", {
      day: "numeric",
      month: "short",
      timeZone,
    }),
    session: scored.length - arr.length + i + 1,
    overall: s.report.scores.overall,
    fluency: s.report.scores.fluency,
    confidence: s.report.scores.confidence,
    speakingSec: s.report.metrics.speakingTimeSec,
    fillers: s.report.metrics.fillers.perMinute,
  }));

  const perDay = new Map<string, number>();
  for (const s of scored) {
    const key = dayKey(new Date(s.completedAt ?? s.createdAt));
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  const daily = Array.from({ length: 28 }, (_, i) => {
    const day = new Date(now);
    day.setDate(day.getDate() - (27 - i));
    return perDay.get(dayKey(day)) ?? 0;
  });

  const drills = scored.filter((x) => x.scenarioId === "daily-drill");
  const drillToday = drills.some((x) => dayNumber(new Date(x.completedAt ?? x.createdAt)) === today);

  return {
    total: sessions.length,
    completed: scored.length,
    unfinished: sessions.length - scored.length,
    thisWeek,
    avgScore: overall.length ? Math.round(mean(overall)!) : null,
    bestScore: overall.length ? Math.max(...overall) : null,
    latest,
    scoreChange: latest && previous ? latest.report.scores.overall - previous.report.scores.overall : null,
    speakingMin: Math.round(speakingSec / 60),
    speakingSec: Math.round(speakingSec),
    fillersPerMin: fillersPerMin === null ? null : Math.round(fillersPerMin * 10) / 10,
    wpm: wpm === null ? null : Math.round(wpm),
    streak,
    skills,
    focus,
    topFillers,
    trend,
    daily,
    practiseNext: latest?.report.practiseNext ?? [],
    drillToday,
    drillsDone: drills.length,
  };
}

export type DashboardStats = ReturnType<typeof dashboardStats>;

export const scoreBarTone = (n: number | null) =>
  n === null
    ? ""
    : n >= 80
      ? "[&_[data-slot=progress-indicator]]:bg-emerald-500"
      : n >= 60
        ? "[&_[data-slot=progress-indicator]]:bg-amber-500"
        : "[&_[data-slot=progress-indicator]]:bg-[#eb5757]";
export const scoreTone = (n: number) =>
  n >= 80
    ? "text-emerald-700 dark:text-emerald-400"
    : n >= 60
      ? "text-amber-700 dark:text-amber-300"
      : "text-danger-text";
export const scorePill = (n: number) => (n >= 80 ? "ok" : n >= 60 ? "wait" : "bad");
