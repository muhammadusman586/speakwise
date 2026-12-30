import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { ArrowRight, ArrowUpRight, AudioLines, Clock, Gauge, Plus, Sparkles, Target, Trophy, MessageSquareWarning } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { ScoreRing, VoiceOrb } from "@/components/app/voice-orb";
import { needsGoalPicker } from "@/lib/goals";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { levelInfo, levelProgress } from "@/lib/levels";
import { dashboardStats, scoreTone } from "@/lib/stats";
import { greeting } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { LoadError } from "@/components/app/load-error";
import { loadDashboardData } from "./data";
import { ScoreChart } from "./score-chart";
import { SessionTable } from "./session-table";
import { StartButton } from "./start-button";
import { GoalPicker } from "./goal-picker";
import { ScenarioIcon } from "./scenario-icon";
import { MentorCard } from "./mentor-card";
import { DrillCard } from "./drill-card";

const barClass = (n: number | null) => (n === null ? "bar-brand" : n >= 80 ? "bar-good" : n >= 60 ? "bar-mid" : "bar-low");

function Delta({ value, lowerIsBetter = false, suffix = "" }: { value: number | null; lowerIsBetter?: boolean; suffix?: string }) {
  if (value === null || value === 0) return <span className="text-[var(--text-3)]">No change</span>;
  const good = lowerIsBetter ? value < 0 : value > 0;
  return (
    <span className={cn("rounded-full px-1.5 py-0.5 text-[13px] font-medium", good ? "bg-emerald-400/10 text-emerald-700 dark:text-emerald-400" : "bg-[#eb5757]/10 text-danger-text")}>
      {value > 0 ? "▲" : "▼"} {Math.abs(value)}
      {suffix} {good ? "better" : "worse"}
    </span>
  );
}

function Stat({ icon: Icon, label, value, unit, foot, className }: { icon: React.ElementType; label: string; value: string; unit?: string; foot: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 px-5 py-5", className)}>
      <p className="flex items-center gap-2 text-[13px] text-[var(--text-3)]">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className="text-[30px] leading-none font-semibold tracking-[-0.035em] tabular-nums">
        {value}
        {unit && <span className="ml-1 text-[13px] font-normal tracking-normal text-[var(--text-4)]">{unit}</span>}
      </p>
      <div className="text-[13px] text-[var(--text-3)]">{foot}</div>
    </div>
  );
}

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const [user, { scenarios, allScenarios, sessions, levels, profile, mentor, error }, timeZone] = await Promise.all([currentUser(), loadDashboardData(), learnerTimeZone()]);
  if (error) {
    return (
      <>
        <PageHeader title="Overview" />
        <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col p-4 md:p-8"><LoadError /></div>
      </>
    );
  }
  if (needsGoalPicker(profile)) {
    return (
      <>
        <PageHeader title="Overview" />
        <GoalPicker saved={profile.goal} />
      </>
    );
  }

  const s = dashboardStats(sessions, timeZone);
  const recent = [...sessions].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 5);
  const suggested = scenarios.find((sc) => s.focus && sc.focusSkills.includes(s.focus.key)) ?? scenarios[0];
  const hasData = s.completed > 0;
  const level = profile?.englishLevel ? levelInfo(profile.englishLevel) : null;
  const progress = levelProgress(levels, profile);
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone });

  return (
    <>
      <PageHeader title="Overview">
        <Link href="/dashboard/practice" className={cn(buttonVariants({ size: "sm" }), "btn-brand h-7 px-3 text-[13px]")}>
          <Plus data-icon="inline-start" /> New practice
        </Link>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-5 p-4 md:p-8">
        <section className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Card className="panel-glow relative gap-0 p-0" data-name="welcome">
            <div aria-hidden className="grain pointer-events-none absolute inset-0 opacity-[0.035]" />
            <div className="relative flex items-center gap-6 p-6 md:p-8">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-[var(--text-3)]">{today}</p>
                <h2 className="title mt-2 text-[30px] md:text-[34px]">
                  {greeting(timeZone)}
                  {user?.firstName ? `, ${user.firstName}` : ""}
                </h2>
                <p className="mt-2 max-w-md text-[14px] leading-relaxed text-[var(--text-3)]">
                  {hasData
                    ? `You've finished ${s.completed} call${s.completed === 1 ? "" : "s"}, ${s.thisWeek} this week.${s.focus ? ` Today, work on your ${s.focus.label.toLowerCase()}.` : ""}`
                    : "Your coach is ready. Finish your first practice call to see your scores here."}
                </p>
                {level && (
                  <Link
                    href="/dashboard/settings"
                    className="mt-5 inline-flex max-w-full items-center gap-2 rounded-full border border-ink/10 bg-ink/[0.03] py-1 pr-3 pl-1 text-[13px] text-[var(--text-2)] transition-colors hover:border-ink/20"
                  >
                    <span className="rounded-full bg-[#7170ff]/20 px-2 py-0.5 text-[13px] font-semibold text-brand-text">{level.id}</span>
                    <span className={cn("font-medium text-foreground", progress && "hidden sm:inline")}>{level.name}</span>
                    {progress ? (
                      <span className="truncate text-emerald-700 dark:text-emerald-400">{progress}</span>
                    ) : (
                      <span className="hidden truncate text-[var(--text-3)] sm:inline">· {level.coach}</span>
                    )}
                  </Link>
                )}
                <div className="mt-6 flex flex-wrap items-center gap-2.5">
                  {suggested && <StartButton scenarioId={suggested.id} label="Start practice call" size="default" className="w-auto" />}
                  <Link href="/dashboard/practice" className={cn(buttonVariants({ variant: "ghost" }), "btn-quiet")}>
                    All scenarios
                  </Link>
                </div>
              </div>
              <VoiceOrb size={128} className="hidden shrink-0 sm:flex" />
            </div>
          </Card>

          <Card className="items-center gap-0 p-6 text-center" data-name="score">
            <p className="flex items-center gap-2 self-start text-[13px] text-[var(--text-3)]">
              <Trophy className="size-3.5" /> Latest score
            </p>
            <div className="my-4">
              <ScoreRing value={s.latest ? s.latest.report.scores.overall : null} label="out of 100" />
            </div>
            <div className="mb-4 h-5">
              {!s.latest ? (
                <span className="text-[13px] text-[var(--text-3)]">No calls yet</span>
              ) : s.scoreChange === null ? (
                <span className="text-[13px] text-[var(--text-3)]">{s.completed > 1 ? "First call of this type" : "Your first scored call"}</span>
              ) : (
                <Delta value={s.scoreChange} suffix=" pts" />
              )}
            </div>
            <div className="grid w-full grid-cols-2 divide-x divide-ink/[0.06] border-t border-ink/[0.06] pt-4 text-left">
              <div className="pr-4">
                <p className="text-[13px] text-[var(--text-4)]">Average</p>
                <p className="text-[18px] font-semibold tabular-nums">{s.avgScore ?? "—"}</p>
              </div>
              <div className="pl-4">
                <p className="text-[13px] text-[var(--text-4)]">Best</p>
                <p className="text-[18px] font-semibold tabular-nums">{s.bestScore ?? "—"}</p>
              </div>
            </div>
          </Card>
        </section>

        <Card className="grid grid-cols-2 gap-0 p-0 lg:grid-cols-4" data-name="kpis">
          <Stat icon={Target} label="Calls finished" value={String(s.completed)} foot={`${s.thisWeek} this week`} />
          <Stat
            icon={Clock}
            label="Speaking time"
            value={s.speakingSec < 60 ? String(s.speakingSec) : String(s.speakingMin)}
            unit={s.speakingSec < 60 ? "sec" : "min"}
            foot="Time you spent talking"
            className="border-l border-ink/[0.06]"
          />
          <Stat
            icon={Gauge}
            label="Pace"
            value={s.wpm ? String(s.wpm) : "—"}
            unit="wpm"
            foot={s.wpm ? (s.wpm > 160 ? "A bit fast. Aim 120–160" : s.wpm < 120 ? "A bit slow. Aim 120–160" : "In range") : "Aim 120–160"}
            className="border-t border-ink/[0.06] lg:border-t-0 lg:border-l"
          />
          <Stat
            icon={MessageSquareWarning}
            label="Fillers per minute"
            value={s.fillersPerMin !== null ? String(s.fillersPerMin) : "—"}
            foot="Lower is better. Aim under 2"
            className="border-t border-l border-ink/[0.06] lg:border-t-0"
          />
        </Card>

        <section className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2" data-name="score-trend">
            <CardHeader>
              <CardTitle className="text-[14px] font-semibold">Are you improving?</CardTitle>
              <CardDescription className="text-[13px] text-[var(--text-3)]">
                {s.trend.length >= 2
                  ? `Overall score across your last ${s.trend.length} calls. Your latest is ${s.latest!.report.scores.overall}.`
                  : "Your score after each call. Do two calls to see a trend."}
              </CardDescription>
              {hasData && (
                <CardAction className="flex gap-3 text-[13px] text-[var(--text-3)]">
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand-text shadow-[0_0_6px_#7170ff]" />Overall</span>
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#4ea7fc]" />Fluency</span>
                </CardAction>
              )}
            </CardHeader>
            <CardContent>
              {hasData ? (
                <ScoreChart data={s.trend} />
              ) : (
                <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-ink/10 text-center">
                  <AudioLines className="size-8 text-[var(--text-4)]" />
                  <p className="max-w-xs text-sm text-[var(--text-3)]">Your progress chart appears after your first call.</p>
                  {scenarios[0] && <StartButton scenarioId={scenarios[0].id} label="Start a 5-minute call" size="default" className="w-auto" />}
                </div>
              )}
            </CardContent>
          </Card>

          <Card data-name="skills">
            <CardHeader>
              <CardTitle className="text-[14px] font-semibold">Skill breakdown</CardTitle>
              <CardDescription className="text-[13px] text-[var(--text-3)]">
                {s.focus ? `${s.focus.label} needs the most work.` : "Average across all your calls."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3.5">
              {s.skills.map((k) => (
                <div key={k.key} className="flex flex-col gap-1.5" title={k.hint}>
                  <div className="flex items-baseline justify-between text-[13px]">
                    <span className={cn("text-[var(--text-2)]", s.focus?.key === k.key && "font-medium text-foreground")}>{k.label}</span>
                    <span className="flex items-baseline gap-2 tabular-nums">
                      {k.change !== null && k.change !== 0 && (
                        <span className={cn("text-[13px]", k.change > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-danger-text")}>
                          {k.change > 0 ? "▲" : "▼"}{Math.abs(k.change)}
                        </span>
                      )}
                      <span className={cn("font-semibold", k.avg !== null && scoreTone(k.avg))}>{k.avg ?? "—"}</span>
                    </span>
                  </div>
                  <div className="bar-track" role="img" aria-label={`${k.label} ${k.avg ?? "no score"} out of 100`}>
                    <div className={cn("bar-fill", barClass(k.avg))} style={{ width: `${k.avg ?? 0}%` }} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <Card className="panel-glow" data-name="focus">
            <CardHeader>
              <CardDescription className="flex items-center gap-2 text-[13px] font-medium text-brand-text">
                <Sparkles className="size-3.5" /> Focus next
              </CardDescription>
              <CardTitle className="text-[16px] font-semibold">{s.focus ? `Work on your ${s.focus.label.toLowerCase()}` : "Do your first call"}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-4">
              <ol className="flex flex-col gap-3 text-[13px] leading-relaxed text-[var(--text-2)]">
                {(s.practiseNext.length ? s.practiseNext : ["Answer in 3 parts: point, example, result.", "Pause instead of saying “um”."])
                  .slice(0, 3)
                  .map((tip, i) => (
                    <li key={tip} className="flex gap-3">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-[13px] font-semibold text-[var(--text-2)] ring-1 ring-ink/10">
                        {i + 1}
                      </span>
                      <span>{tip}</span>
                    </li>
                  ))}
              </ol>
              {suggested && <StartButton className="mt-auto" scenarioId={suggested.id} label={`Practise: ${suggested.title}`} size="default" />}
            </CardContent>
          </Card>

          <Card data-name="fillers">
            <CardHeader>
              <CardTitle className="text-[14px] font-semibold">Words to watch</CardTitle>
              <CardDescription className="text-[13px] text-[var(--text-3)]">Your most-used filler words, all calls.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              {s.topFillers.length ? (
                <ul className="flex flex-col gap-3">
                  {s.topFillers.map(([word, n]) => (
                    <li key={word} className="flex items-center gap-3 text-[13px]">
                      <span className="w-20 truncate font-medium">“{word}”</span>
                      <span className="bar-track flex-1">
                        <span className="bar-fill bar-mid block" style={{ width: `${(n / s.topFillers[0][1]) * 100}%` }} />
                      </span>
                      <span className="w-6 text-right tabular-nums text-[var(--text-3)]">{n}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink/10 py-8 text-center">
                  <span className="flex size-9 items-center justify-center rounded-full bg-emerald-400/10 ring-1 ring-emerald-400/25">
                    <Gauge className="size-4 text-emerald-700 dark:text-emerald-400" />
                  </span>
                  <p className="text-[13px] text-[var(--text-3)]">{hasData ? "No filler words so far. Nice." : "Shows up after your first call."}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="md:col-span-2 lg:col-span-1" data-name="quick-start">
            <CardHeader>
              <CardTitle className="text-[14px] font-semibold">Quick start</CardTitle>
              <CardDescription className="text-[13px] text-[var(--text-3)]">Jump into a scenario.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5">
              {scenarios.map((sc) => (
                <div key={sc.id} className="group flex items-center gap-3 rounded-lg p-2 -mx-2 transition-colors hover:bg-ink/[0.03]">
                  <ScenarioIcon id={sc.id} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{sc.title}</p>
                    <p className="truncate text-[13px] text-[var(--text-3)]">AI plays {sc.aiRole} · ~{sc.defaultDurationMin} min</p>
                  </div>
                  <StartButton scenarioId={sc.id} label="Start" size="sm" variant="outline" className="w-auto" />
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-5 md:grid-cols-2">
          <DrillCard focus={s.practiseNext[0] ?? null} doneToday={s.drillToday} streak={s.streak} />
          <MentorCard progress={mentor} />
        </section>

        <Card className="pb-0" data-name="recent">
          <CardHeader>
            <CardTitle className="text-[14px] font-semibold">Recent sessions</CardTitle>
            <CardDescription className="text-[13px] text-[var(--text-3)]">
              {sessions.length ? "Open a call to see its full report." : "Nothing here yet."}
              {s.unfinished > 0 && <span className="ml-2 inline-block rounded-full border border-ink/10 px-2 py-0.5 text-[13px] whitespace-nowrap">{s.unfinished} unfinished</span>}
            </CardDescription>
            <CardAction>
              <Link href="/dashboard/history" className="flex items-center gap-1 text-[13px] max-md:-mt-3 max-md:min-h-11 text-[var(--text-3)] hover:text-foreground">
                View all <ArrowUpRight className="size-3.5" />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="px-0">
            {recent.length ? (
              <SessionTable timeZone={timeZone} sessions={recent} scenarios={allScenarios} />
            ) : (
              <p className="flex items-center gap-2 px-4 pb-6 text-sm text-[var(--text-3)]">
                <ArrowRight className="size-4" /> Your calls will be listed here.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
