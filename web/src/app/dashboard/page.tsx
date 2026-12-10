import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { ArrowRight, AudioLines, Clock, Gauge, Lightbulb, MessageSquareWarning, Plus, Target, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/app/page-header";
import { dashboardStats, scoreTone } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { ApiError } from "./api-error";
import { loadDashboardData } from "./data";
import { ScoreChart } from "./score-chart";
import { SessionTable } from "./session-table";
import { StartButton } from "./start-button";
import { LevelCard } from "./level-card";

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Delta({ value, lowerIsBetter = false, suffix = "" }: { value: number | null; lowerIsBetter?: boolean; suffix?: string }) {
  if (value === null || value === 0) return <span className="text-muted-foreground">No change</span>;
  const good = lowerIsBetter ? value < 0 : value > 0;
  return (
    <span className={good ? "text-emerald-600" : "text-rose-600"}>
      {value > 0 ? "▲" : "▼"} {Math.abs(value)}
      {suffix} {good ? "better" : "worse"}
    </span>
  );
}

function Kpi({ icon: Icon, label, value, unit, foot }: { icon: React.ElementType; label: string; value: string; unit?: string; foot: React.ReactNode }) {
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          <Icon className="size-4" /> {label}
        </CardDescription>
        <CardTitle className="text-3xl font-semibold tracking-tight">
          {value}
          {unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{foot}</CardContent>
    </Card>
  );
}

export default async function OverviewPage() {
  const [user, { scenarios, allScenarios, sessions, profile, error }] = await Promise.all([currentUser(), loadDashboardData()]);
  const s = dashboardStats(sessions);
  const recent = [...sessions].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 5);
  const suggested = scenarios.find((sc) => s.weakest && sc.focusSkills.includes(s.weakest.key)) ?? scenarios[0];
  const hasData = s.completed > 0;

  return (
    <>
      <PageHeader title="Overview">
        <Link href="/dashboard/practice" className={buttonVariants({ size: "sm" })}>
          <Plus data-icon="inline-start" /> New practice
        </Link>
      </PageHeader>

      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">
            {greeting()}
            {user?.firstName ? `, ${user.firstName}` : ""}
          </h2>
          <p className="text-sm text-muted-foreground">
            {hasData
              ? `You've finished ${s.completed} call${s.completed === 1 ? "" : "s"}, ${s.thisWeek} this week. Here's how your speaking is going.`
              : "Finish your first practice call to see your scores here."}
          </p>
        </div>

        <ApiError message={error} />

        <LevelCard profile={profile} />

        {/* KPI tiles */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-name="kpis">
          <Kpi
            icon={Trophy}
            label="Latest score"
            value={s.latest ? String(s.latest.report.scores.overall) : "—"}
            unit="/100"
            foot={!s.latest ? "No calls yet" : s.scoreChange === null ? "Your first scored call" : <Delta value={s.scoreChange} suffix=" pts" />}
          />
          <Kpi
            icon={Target}
            label="Average score"
            value={s.avgScore !== null ? String(s.avgScore) : "—"}
            unit="/100"
            foot={s.bestScore !== null ? `Best so far: ${s.bestScore}` : "Goal: 80+"}
          />
          <Kpi
            icon={Clock}
            label="Speaking time"
            value={s.speakingSec < 60 ? String(s.speakingSec) : String(s.speakingMin)}
            unit={s.speakingSec < 60 ? "sec" : "min"}
            foot={`${s.completed} call${s.completed === 1 ? "" : "s"} · ${s.thisWeek} this week`}
          />
          <Kpi
            icon={MessageSquareWarning}
            label="Fillers per minute"
            value={s.fillersPerMin !== null ? String(s.fillersPerMin) : "—"}
            foot={s.wpm ? `Pace: ${s.wpm} words/min (aim 120–160)` : "Lower is better. Aim under 2."}
          />
        </section>

        {/* Trend + skills */}
        <section className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2" data-name="score-trend">
            <CardHeader>
              <CardTitle>Are you improving?</CardTitle>
              <CardDescription>
                {s.trend.length >= 2
                  ? `Overall score across your last ${s.trend.length} calls. Your latest is ${s.latest!.report.scores.overall}.`
                  : "Your score after each call. Do two calls to see a trend."}
              </CardDescription>
              {hasData && (
                <CardAction className="flex gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-1" />Overall</span>
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-chart-3" />Fluency</span>
                </CardAction>
              )}
            </CardHeader>
            <CardContent>
              {hasData ? (
                <ScoreChart data={s.trend} />
              ) : (
                <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed text-center">
                  <AudioLines className="size-8 text-muted-foreground" />
                  <p className="max-w-xs text-sm text-muted-foreground">Your progress chart appears after your first call.</p>
                  {scenarios[0] && <StartButton scenarioId={scenarios[0].id} label="Start a 5-minute call" size="default" />}
                </div>
              )}
            </CardContent>
          </Card>

          <Card data-name="skills">
            <CardHeader>
              <CardTitle>Skill breakdown</CardTitle>
              <CardDescription>
                {s.weakest ? `${s.weakest.label} needs the most work.` : "Average across all your calls."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {s.skills.map((k) => (
                <div key={k.key} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium">{k.label}</span>
                    <span className="flex items-baseline gap-2 tabular-nums">
                      {k.change !== null && k.change !== 0 && (
                        <span className={cn("text-xs", k.change > 0 ? "text-emerald-600" : "text-rose-600")}>
                          {k.change > 0 ? "▲" : "▼"}{Math.abs(k.change)}
                        </span>
                      )}
                      <span className={cn("font-semibold", k.avg !== null && scoreTone(k.avg))}>{k.avg ?? "—"}</span>
                    </span>
                  </div>
                  <Progress value={k.avg ?? 0} aria-label={`${k.label} ${k.avg ?? "no score"} out of 100`} />
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        {/* Focus + fillers + quick start */}
        <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Card className="bg-primary/5 ring-primary/20" data-name="focus">
            <CardHeader>
              <CardDescription className="flex items-center gap-2 text-primary">
                <Lightbulb className="size-4" /> Focus next
              </CardDescription>
              <CardTitle>{s.weakest ? `Work on your ${s.weakest.label.toLowerCase()}` : "Do your first call"}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-4">
              <ul className="flex flex-col gap-2 text-sm">
                {(s.practiseNext.length ? s.practiseNext : ["Answer in 3 parts: point, example, result.", "Pause instead of saying “um”."])
                  .slice(0, 3)
                  .map((tip) => (
                    <li key={tip} className="flex gap-2">
                      <ArrowRight className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{tip}</span>
                    </li>
                  ))}
              </ul>
              {suggested && (
                <StartButton className="mt-auto" scenarioId={suggested.id} label={`Practise: ${suggested.title}`} size="default" />
              )}
            </CardContent>
          </Card>

          <Card data-name="fillers">
            <CardHeader>
              <CardTitle>Words to watch</CardTitle>
              <CardDescription>Your most-used filler words, all calls.</CardDescription>
            </CardHeader>
            <CardContent>
              {s.topFillers.length ? (
                <ul className="flex flex-col gap-3">
                  {s.topFillers.map(([word, n]) => (
                    <li key={word} className="flex items-center gap-3 text-sm">
                      <span className="w-20 truncate font-medium">“{word}”</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-chart-5" style={{ width: `${(n / s.topFillers[0][1]) * 100}%` }} />
                      </span>
                      <span className="w-6 text-right tabular-nums text-muted-foreground">{n}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Gauge className="size-4" /> {hasData ? "No filler words so far. Nice." : "Shows up after your first call."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="md:col-span-2 lg:col-span-1" data-name="quick-start">
            <CardHeader>
              <CardTitle>Quick start</CardTitle>
              <CardDescription>Jump into a scenario.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col divide-y">
              {scenarios.map((sc) => (
                <div key={sc.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{sc.title}</p>
                    <p className="text-xs text-muted-foreground">AI plays {sc.aiRole} · ~{sc.defaultDurationMin} min</p>
                  </div>
                  <StartButton scenarioId={sc.id} label="Start" size="sm" variant="outline" />
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        {/* Recent sessions */}
        <Card className="pb-0" data-name="recent">
          <CardHeader>
            <CardTitle>Recent sessions</CardTitle>
            <CardDescription>
              {sessions.length ? "Open a call to see its full report." : "Nothing here yet."}
              {s.unfinished > 0 && <Badge variant="outline" className="ml-2">{s.unfinished} unfinished</Badge>}
            </CardDescription>
            {sessions.length > 5 && (
              <CardAction>
                <Link href="/dashboard/history" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  View all <ArrowRight data-icon="inline-end" />
                </Link>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="px-0">
            {recent.length ? (
              <SessionTable sessions={recent} scenarios={allScenarios} />
            ) : (
              <p className="px-4 pb-6 text-sm text-muted-foreground">Your calls will be listed here.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
