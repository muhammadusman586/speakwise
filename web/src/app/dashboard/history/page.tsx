import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { VoiceOrb } from "@/components/app/voice-orb";
import { dashboardStats } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { LoadError } from "@/components/app/load-error";
import { loadDashboardData } from "../data";
import { Progress } from "../score-chart";
import { SessionTable } from "../session-table";
import { StartButton } from "../start-button";

const filters = [
  { id: "all", label: "All" },
  { id: "completed", label: "Completed" },
  { id: "unfinished", label: "Unfinished" },
] as const;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "all" } = await searchParams;
  const { allScenarios: scenarios, sessions, error } = await loadDashboardData();
  if (error) {
    return (
      <>
        <PageHeader title="History" />
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-4 md:p-8"><LoadError /></div>
      </>
    );
  }
  const s = dashboardStats(sessions);
  const sorted = [...sessions].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const counts = { all: sorted.length, completed: sorted.length - s.unfinished, unfinished: s.unfinished };
  const rows = sorted.filter((x) => (show === "completed" ? x.status === "completed" : show === "unfinished" ? x.status !== "completed" : true));

  const types = [...new Set(sorted.filter((call) => call.status === "completed" && call.report).map((call) => call.scenarioId))];
  const series = types.map((id) => {
    const { trend, scoreChange } = dashboardStats(sessions.filter((call) => call.scenarioId === id));
    return { id, title: scenarios.find((scenario) => scenario.id === id)?.title ?? id, trend, scoreChange };
  });

  return (
    <>
      <PageHeader title="History" streak={s.streak} />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:px-6 md:py-10">
        {series.length > 0 && <Progress key={s.latest?.id} series={series} initial={s.latest?.scenarioId} />}

        <Card className="gap-0 p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/[0.06] px-4 py-3">
            <h3 className="text-[14px] font-semibold">Every call</h3>
            <nav className="flex gap-0.5 rounded-[10px] bg-ink/[0.04] p-[3px] ring-1 ring-ink/[0.06]" aria-label="Filter calls">
              {filters.map((f) => (
                <Link
                  key={f.id}
                  href={f.id === "all" ? "/dashboard/history" : `/dashboard/history?show=${f.id}`}
                  aria-current={show === f.id ? "page" : undefined}
                  className={cn(
                    "flex h-7 items-center max-md:h-11 gap-1.5 rounded-[7px] px-2.5 text-[13px] text-[var(--text-3)] transition-colors hover:text-foreground",
                    show === f.id && "bg-ink/[0.08] text-foreground shadow-[inset_0_1px_0_#ffffff14]",
                  )}
                >
                  {f.label} <span className="text-[13px] tabular-nums text-[var(--text-2)]">{counts[f.id]}</span>
                </Link>
              ))}
            </nav>
          </div>
          {rows.length ? (
            <SessionTable deletable sessions={rows} scenarios={scenarios} />
          ) : (
            <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
              <VoiceOrb size={56} rings={false} />
              <div>
                <p className="text-[15px] font-semibold">{sorted.length ? "Nothing here" : "No calls yet"}</p>
                <p className="mt-1 text-[13px] text-[var(--text-3)]">
                  {sorted.length ? "No calls match this filter." : "Your first practice call will show up here with its score."}
                </p>
              </div>
              {!sorted.length && <StartButton scenarioId="job-interview" size="default" label="Start your first call" className="w-auto" />}
            </div>
          )}
        </Card>
      </main>
    </>
  );
}
