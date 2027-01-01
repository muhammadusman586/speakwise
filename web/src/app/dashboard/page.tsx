import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import {
  ArrowRight,
  AudioLines,
  Clock,
  Gauge,
  LayoutList,
  MessageSquareWarning,
  PhoneCall,
  Plus,
  Target,
  Trophy,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { LoadError } from "@/components/app/load-error";
import { PageHeader, PageTitle, SectionTitle } from "@/components/app/page-header";
import { needsGoalPicker } from "@/lib/goals";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { levelInfo, levelProgress } from "@/lib/levels";
import { dashboardStats } from "@/lib/stats";
import { greeting } from "@/lib/time-zone";
import { cn } from "@/lib/utils";
import { loadDashboardData } from "./data";
import { DrillCard } from "./drill-card";
import { GoalPicker } from "./goal-picker";
import { MentorCard } from "./mentor-card";
import { DotChart, Meter, PaceRange, TickChart } from "./mini-charts";
import { PageBody, Panel } from "./panel";
import { ScenarioIcon } from "./scenario-icon";
import { ScoreChart } from "./score-chart";
import { SessionTable } from "./session-table";
import { StartButton } from "./start-button";
import { StatCard } from "./stat-card";

const plainAction =
  "inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-[var(--text-2)] hover:text-foreground max-md:min-h-11 max-md:min-w-11";

function paceNote(wpm: number | null) {
  if (!wpm) return "Aim 120–160";
  if (wpm > 160) return "A bit fast. Aim 120–160";
  if (wpm < 120) return "A bit slow. Aim 120–160";
  return "In range";
}

function Delta({ value }: { value: number }) {
  if (value === 0) return <span className="pill">No change</span>;

  return (
    <span className="pill" data-tone={value > 0 ? "ok" : "bad"}>
      {value > 0 ? "▲" : "▼"} {Math.abs(value)} pts
      <span className="sr-only">{value > 0 ? "better" : "worse"}</span>
    </span>
  );
}

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const [user, { scenarios, allScenarios, sessions, levels, profile, mentor, error }, timeZone] = await Promise.all([
    currentUser(),
    loadDashboardData(),
    learnerTimeZone(),
  ]);

  if (error) {
    return (
      <>
        <PageHeader title="Overview" />
        <PageBody>
          <LoadError />
        </PageBody>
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
  const tips = s.practiseNext.length
    ? s.practiseNext
    : ["Answer in 3 parts: point, example, result.", "Pause instead of saying “um”."];
  const lastCalls = `Your last ${s.trend.length} call${s.trend.length === 1 ? "" : "s"}`;

  return (
    <>
      <PageHeader title="Overview">
        <Link href="/dashboard/practice" className={plainAction}>
          <Plus className="icon" /> New practice
        </Link>
      </PageHeader>

      <PageBody>
        <section data-name="welcome" className="flex flex-col gap-3">
          <PageTitle
            title={`${greeting(timeZone)}${user?.firstName ? `, ${user.firstName}` : ""}`}
            description={
              hasData
                ? `${today}. You've finished ${s.completed} call${s.completed === 1 ? "" : "s"}, ${s.thisWeek} this week.${s.focus ? ` Today, work on your ${s.focus.label.toLowerCase()}.` : ""}`
                : `${today}. Your coach is ready. Finish your first practice call to see your scores here.`
            }
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link href="/dashboard/practice" className={cn(plainAction, "order-last sm:order-none")}>
                <LayoutList className="icon" /> All scenarios
              </Link>
              {suggested && (
                <StartButton scenarioId={suggested.id} label="Start practice call" size="default" className="w-auto" />
              )}
            </div>
          </PageTitle>
          {level && (
            <Link
              href="/dashboard/settings"
              className="flex w-fit max-w-full flex-wrap items-center gap-x-2 text-[13px] text-[var(--text-3)] hover:text-foreground max-md:min-h-11"
            >
              <span className="pill" data-tone="track">
                {level.id}
              </span>
              <span className="font-medium text-foreground">{level.name}</span>
              <span className={cn(progress && "text-[var(--ok-text)]")}>{progress ?? level.coach}</span>
            </Link>
          )}
        </section>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-6 xl:grid-cols-5" data-name="kpis">
          <div className="col-span-2 grid lg:col-span-3 xl:col-span-1" data-name="score">
            <StatCard
              icon={Trophy}
              tone="purple"
              label="Latest score"
              value={s.latest ? s.latest.report.scores.overall : "—"}
              unit="/ 100"
              foot={
                <>
                  Average <b className="font-medium text-foreground">{s.avgScore ?? "—"}</b> · Best{" "}
                  <b className="font-medium text-foreground">{s.bestScore ?? "—"}</b>
                </>
              }
              note={
                !s.latest
                  ? "No calls yet"
                  : s.scoreChange === null
                    ? s.completed > 1
                      ? "First call of this type"
                      : "Your first scored call"
                    : undefined
              }
              aside={s.latest && s.scoreChange !== null ? <Delta value={s.scoreChange} /> : undefined}
            >
              <TickChart
                values={s.trend.map((t) => t.overall)}
                label={hasData ? `Scores of ${lastCalls.toLowerCase()}` : "No scores yet"}
              />
            </StatCard>
          </div>
          <div className="col-span-2 grid sm:col-span-1 lg:col-span-3 xl:col-span-1">
            <StatCard
              icon={PhoneCall}
              tone="orange"
              label="Calls finished"
              value={s.completed}
              foot={`${s.thisWeek} this week`}
              note="Last 4 weeks, by day"
            >
              <DotChart
                values={s.daily}
                from={21}
                label={`Calls finished on each of the last 28 days, ${s.thisWeek} this week`}
              />
            </StatCard>
          </div>
          <div className="col-span-2 grid sm:col-span-1 lg:col-span-2 xl:col-span-1">
            <StatCard
              icon={Clock}
              tone="green"
              label="Speaking time"
              value={s.speakingSec < 60 ? s.speakingSec : s.speakingMin}
              unit={s.speakingSec < 60 ? "sec" : "min"}
              foot="Time you spent talking"
              note={hasData ? lastCalls : "No calls yet"}
            >
              <TickChart
                values={s.trend.map((t) => t.speakingSec)}
                label={`Time spent talking in ${lastCalls.toLowerCase()}`}
              />
            </StatCard>
          </div>
          <div className="grid lg:col-span-2 xl:col-span-1">
            <StatCard icon={Gauge} tone="purple" label="Pace" value={s.wpm ?? "—"} unit="wpm" foot={paceNote(s.wpm)}>
              <PaceRange value={s.wpm} />
            </StatCard>
          </div>
          <div className="grid lg:col-span-2 xl:col-span-1">
            <StatCard
              icon={MessageSquareWarning}
              tone="orange"
              label="Fillers per minute"
              value={s.fillersPerMin ?? "—"}
              foot="Lower is better. Aim under 2"
            >
              <TickChart
                values={s.trend.map((t) => t.fillers)}
                label={`Fillers per minute in ${lastCalls.toLowerCase()}`}
              />
            </StatCard>
          </div>
        </section>

        <section className="grid gap-3 lg:grid-cols-3">
          <Panel
            name="score-trend"
            className="lg:col-span-2"
            title="Are you improving?"
            description={
              s.trend.length >= 2
                ? `Overall score across your last ${s.trend.length} calls. Your latest is ${s.latest!.report.scores.overall}.`
                : "Your score after each call. Do two calls to see a trend."
            }
            action={
              hasData && (
                <div className="flex gap-4 text-[13px] text-[var(--text-2)]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-0.5 w-3.5 bg-[var(--tone-purple)]" /> Overall
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3.5 border-t-2 border-dashed border-[var(--text-4)]" /> Fluency
                  </span>
                </div>
              )
            }
          >
            {hasData ? (
              <ScoreChart data={s.trend} />
            ) : (
              <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl bg-[var(--column)] text-center">
                <AudioLines className="size-7 text-[var(--text-4)]" strokeWidth={1.5} />
                <p className="max-w-xs text-sm text-[var(--text-3)]">
                  Your progress chart appears after your first call.
                </p>
                {scenarios[0] && (
                  <StartButton
                    scenarioId={scenarios[0].id}
                    label="Start a 5-minute call"
                    size="default"
                    variant="outline"
                    className="w-auto"
                  />
                )}
              </div>
            )}
          </Panel>

          <Panel
            name="skills"
            title="Skill breakdown"
            description={s.focus ? `${s.focus.label} needs the most work.` : "Average across all your calls."}
          >
            <ul className="flex flex-1 flex-col justify-between gap-3">
              {s.skills.map((k) => (
                <li key={k.key} className="flex flex-col gap-1.5" title={k.hint}>
                  <div className="flex items-baseline justify-between text-[14px]">
                    <span className={s.focus?.key === k.key ? "font-medium" : "text-[var(--text-2)]"}>{k.label}</span>
                    <span className="flex items-baseline gap-2 tabular-nums">
                      {!!k.change && (
                        <span
                          className={cn(
                            "text-[13px]",
                            k.change > 0 ? "text-[var(--ok-text)]" : "text-[var(--bad-text)]",
                          )}
                        >
                          {k.change > 0 ? "▲" : "▼"}
                          {Math.abs(k.change)}
                        </span>
                      )}
                      <span className="w-6 text-right font-medium">{k.avg ?? "—"}</span>
                    </span>
                  </div>
                  <Meter
                    value={k.avg}
                    label={`${k.label} ${k.avg ?? "no score"} out of 100`}
                    tone={s.focus?.key === k.key ? "focus" : undefined}
                  />
                </li>
              ))}
            </ul>
          </Panel>
        </section>

        <SectionTitle title="What to practise next" description="Short steps, picked from your latest report." />

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Panel
            name="focus"
            title={
              <span className="flex items-center gap-2">
                <Target className="icon text-[var(--tone-purple)]" />
                {s.focus ? `Work on your ${s.focus.label.toLowerCase()}` : "Do your first call"}
              </span>
            }
            description="Focus next"
          >
            <ol className="column flex-1">
              {tips.slice(0, 3).map((tip, i) => (
                <li key={tip} className="item flex flex-1 items-center gap-3 px-3 py-2.5 text-[14px] leading-snug">
                  <span className="text-[13px] font-medium text-[var(--text-3)] tabular-nums">{i + 1}</span>
                  {tip}
                </li>
              ))}
            </ol>
            {suggested && (
              <StartButton
                scenarioId={suggested.id}
                label={`Practise: ${suggested.title}`}
                size="default"
                variant="outline"
              />
            )}
          </Panel>
          <DrillCard focus={s.practiseNext[0] ?? null} doneToday={s.drillToday} streak={s.streak} />
          <MentorCard progress={mentor} />
        </section>

        <section className="grid gap-3 lg:grid-cols-3">
          <Panel name="quick-start" className="lg:col-span-2" title="Quick start" description="Jump into a scenario.">
            <ul className="column">
              {scenarios.map((sc) => (
                <li key={sc.id} className="item flex items-center gap-3 px-3 py-2">
                  <ScenarioIcon id={sc.id} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium">{sc.title}</p>
                    <p className="text-[13px] text-[var(--text-3)]">
                      AI plays {sc.aiRole} · ~{sc.defaultDurationMin} min
                    </p>
                  </div>
                  <StartButton scenarioId={sc.id} label="Start" size="sm" variant="outline" className="w-auto" />
                </li>
              ))}
            </ul>
          </Panel>

          <Panel name="fillers" title="Words to watch" description="Your most-used filler words, all calls.">
            {s.topFillers.length ? (
              <ul className="flex flex-1 flex-col justify-between gap-4">
                {s.topFillers.map(([word, n], i) => (
                  <li key={word} className="flex flex-col gap-1.5 text-[14px]">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate">“{word}”</span>
                      <span className="font-medium tabular-nums">{n}</span>
                    </div>
                    <Meter
                      value={(n / s.topFillers[0][1]) * 100}
                      label={`${word}, said ${n} times`}
                      tone={i === 0 ? "focus" : undefined}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl bg-[var(--column)] py-10 text-center">
                <Gauge className="size-6 text-[var(--text-4)]" strokeWidth={1.5} />
                <p className="text-[13px] text-[var(--text-3)]">
                  {hasData ? "No filler words so far. Nice." : "Shows up after your first call."}
                </p>
              </div>
            )}
          </Panel>
        </section>

        <SectionTitle
          title="Recent sessions"
          description={
            <span className="flex flex-wrap items-center gap-2">
              {sessions.length ? "Open a call to see its full report." : "Nothing here yet."}
              {s.unfinished > 0 && <span className="pill">{s.unfinished} unfinished</span>}
            </span>
          }
        >
          <Link href="/dashboard/history" className={plainAction}>
            View all <ArrowRight className="icon" />
          </Link>
        </SectionTitle>

        <Card className="gap-0 p-0" data-name="recent">
          {recent.length ? (
            <SessionTable timeZone={timeZone} sessions={recent} scenarios={allScenarios} />
          ) : (
            <p className="p-6 text-center text-sm text-[var(--text-3)]">Your calls will be listed here.</p>
          )}
        </Card>
      </PageBody>
    </>
  );
}
