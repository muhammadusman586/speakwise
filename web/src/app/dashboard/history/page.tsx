import Link from "next/link";
import { CircleCheck, CircleDashed, Clock, List, PhoneCall, Star, Trophy } from "lucide-react";
import { LoadError } from "@/components/app/load-error";
import { PageHeader, PageTitle, SectionTitle } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { dashboardStats, isScored } from "@/lib/stats";
import { loadDashboardData } from "../data";
import { DotChart, Meter, TickChart } from "../mini-charts";
import { PageBody } from "../panel";
import { SessionTable } from "../session-table";
import { StartButton } from "../start-button";
import { StatCard } from "../stat-card";

const filters = [
  { id: "all", label: "All", icon: List },
  { id: "completed", label: "Completed", icon: CircleCheck },
  { id: "unfinished", label: "Unfinished", icon: CircleDashed },
] as const;

function duration(sec: number) {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.round(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h ${Math.round((sec % 3600) / 60)}m`;
}

export const metadata = { title: "History" };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "all" } = await searchParams;
  const [{ allScenarios: scenarios, sessions, error }, timeZone] = await Promise.all([
    loadDashboardData(),
    learnerTimeZone(),
  ]);

  if (error) {
    return (
      <>
        <PageHeader title="History" />
        <PageBody>
          <LoadError />
        </PageBody>
      </>
    );
  }

  const s = dashboardStats(sessions, timeZone);
  const sorted = [...sessions].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const counts = { all: sorted.length, completed: sorted.length - s.unfinished, unfinished: s.unfinished };
  const rows = sorted.filter((x) => (show === "completed" ? isScored(x) : show === "unfinished" ? !isScored(x) : true));

  return (
    <>
      <PageHeader title="History" />
      <PageBody>
        <PageTitle title="Your calls" description="Calls where you didn't speak are hidden after a day." />

        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard
            icon={PhoneCall}
            tone="orange"
            label="Calls scored"
            value={s.completed}
            foot={`${s.thisWeek} this week`}
          >
            <DotChart values={s.daily} from={21} label="Calls scored on each of the last 28 days" />
          </StatCard>
          <StatCard
            icon={Star}
            tone="purple"
            label="Average score"
            value={s.avgScore ?? "—"}
            foot="Across scored calls"
          >
            <Meter value={s.avgScore} size="lg" label={`Average score ${s.avgScore ?? "none"} out of 100`} />
          </StatCard>
          <StatCard icon={Trophy} tone="purple" label="Best score" value={s.bestScore ?? "—"} foot="Your personal best">
            <Meter value={s.bestScore} size="lg" label={`Best score ${s.bestScore ?? "none"} out of 100`} />
          </StatCard>
          <StatCard
            icon={Clock}
            tone="green"
            label="Speaking time"
            value={duration(s.speakingSec)}
            foot="Time spent talking"
          >
            <TickChart
              values={s.trend.map((t) => t.speakingSec)}
              label={`Time spent talking in your last ${s.trend.length} calls`}
            />
          </StatCard>
        </section>

        <SectionTitle title="Every call">
          <nav className="tabs" aria-label="Filter calls">
            {filters.map(({ id, label, icon: Icon }) => (
              <Link
                key={id}
                href={id === "all" ? "/dashboard/history" : `/dashboard/history?show=${id}`}
                aria-current={show === id ? "page" : undefined}
                className="tab max-sm:px-2"
              >
                <Icon className="icon max-sm:hidden" /> {label}{" "}
                <span className="font-normal text-[var(--text-3)] tabular-nums">{counts[id]}</span>
              </Link>
            ))}
          </nav>
        </SectionTitle>

        <Card className="gap-0 p-0">
          {rows.length ? (
            <SessionTable deletable timeZone={timeZone} sessions={rows} scenarios={scenarios} />
          ) : (
            <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <PhoneCall className="size-7 text-[var(--text-3)]" strokeWidth={1.5} />
              <div>
                <p className="text-[15px] font-medium">{sorted.length ? "Nothing here" : "No calls yet"}</p>
                <p className="mt-1 text-[14px] text-[var(--text-3)]">
                  {sorted.length
                    ? "No calls match this filter."
                    : "Your first practice call will show up here with its score."}
                </p>
              </div>
              {!sorted.length && (
                <StartButton
                  scenarioId="job-interview"
                  size="default"
                  label="Start your first call"
                  className="w-auto"
                />
              )}
            </div>
          )}
        </Card>
      </PageBody>
    </>
  );
}
