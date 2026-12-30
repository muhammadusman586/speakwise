import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { VoiceOrb } from "@/components/app/voice-orb";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { dashboardStats, isScored } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { LoadError } from "@/components/app/load-error";
import { loadDashboardData } from "../data";
import { SessionTable } from "../session-table";
import { StartButton } from "../start-button";

const filters = [
  { id: "all", label: "All" },
  { id: "completed", label: "Completed" },
  { id: "unfinished", label: "Unfinished" },
] as const;

const duration = (sec: number) => (sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.round(sec / 60)}m` : `${Math.floor(sec / 3600)}h ${Math.round((sec % 3600) / 60)}m`);

export const metadata = { title: "History" };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "all" } = await searchParams;
  const [{ allScenarios: scenarios, sessions, error }, timeZone] = await Promise.all([loadDashboardData(), learnerTimeZone()]);
  if (error) {
    return (
      <>
        <PageHeader title="History" />
        <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col p-4 md:p-8"><LoadError /></div>
      </>
    );
  }
  const s = dashboardStats(sessions, timeZone);
  const sorted = [...sessions].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const counts = { all: sorted.length, completed: sorted.length - s.unfinished, unfinished: s.unfinished };
  const rows = sorted.filter((x) => (show === "completed" ? isScored(x) : show === "unfinished" ? !isScored(x) : true));

  const tiles = [
    { label: "Calls scored", value: s.completed, note: `${s.thisWeek} this week` },
    { label: "Average score", value: s.avgScore ?? "—", note: "Across scored calls" },
    { label: "Best score", value: s.bestScore ?? "—", note: "Your personal best" },
    { label: "Speaking time", value: duration(s.speakingSec), note: "Time spent talking" },
  ];

  return (
    <>
      <PageHeader title="History" />
      <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-6 p-4 md:p-8">
        <div>
          <p className="eyebrow">Your calls</p>
          <h2 className="title mt-2 text-[30px]">History</h2>
          <p className="mt-1.5 text-[14px] text-[var(--text-3)]">Calls where you didn&apos;t speak are hidden after a day.</p>
        </div>

        <Card className="grid grid-cols-2 gap-0 p-0 lg:grid-cols-4">
          {tiles.map((t, i) => (
            <div key={t.label} className={cn("p-5", i % 2 === 1 && "border-l border-ink/[0.06]", i >= 2 && "border-t border-ink/[0.06] lg:border-t-0", i === 2 && "lg:border-l")}>
              <p className="text-[13px] text-[var(--text-3)]">{t.label}</p>
              <p className="mt-2 text-[28px] leading-none font-semibold tracking-[-0.035em] tabular-nums">{t.value}</p>
              <p className="mt-2 text-[13px] text-[var(--text-4)]">{t.note}</p>
            </div>
          ))}
        </Card>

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
            <SessionTable deletable timeZone={timeZone} sessions={rows} scenarios={scenarios} />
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
      </div>
    </>
  );
}
