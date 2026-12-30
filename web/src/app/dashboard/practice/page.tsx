import { Clock, Sparkles, Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { dashboardStats } from "@/lib/stats";
import { PLACEMENT_ID } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { LoadError } from "@/components/app/load-error";
import { loadDashboardData } from "../data";
import { StartButton } from "../start-button";
import { ScenarioIcon } from "../scenario-icon";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const metadata = { title: "Practice" };

export default async function PracticePage() {
  const [{ scenarios, allScenarios, sessions, profile, error }, timeZone] = await Promise.all([loadDashboardData(), learnerTimeZone()]);
  if (error) {
    return (
      <>
        <PageHeader title="Practice" />
        <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col p-4 md:p-8"><LoadError /></div>
      </>
    );
  }
  const { focus } = dashboardStats(sessions, timeZone);
  const placement = allScenarios.find((s) => s.id === PLACEMENT_ID);

  return (
    <>
      <PageHeader title="Practice" />
      <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-8 p-4 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Practice room</p>
            <h2 className="title mt-2 text-[30px]">Choose a scenario</h2>
            <p className="mt-1.5 max-w-xl text-[14px] text-[var(--text-3)]">
              The AI stays in role for the whole call. Speak naturally and get a full report when you hang up.
            </p>
          </div>
          {focus && (
            <span className="chip">
              <Target className="size-3.5 text-brand-text" /> Working on <span className="font-medium text-foreground">{focus.label.toLowerCase()}</span>
            </span>
          )}
        </div>

        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {scenarios.map((s) => {
            const recommended = !!focus && s.focusSkills.includes(focus.key);
            const done = sessions.filter((x) => x.scenarioId === s.id && x.status === "completed" && x.report);
            const best = done.length ? Math.max(...done.map((x) => x.report!.scores.overall)) : null;
            return (
              <Card
                key={s.id}
                data-name={`scenario-${s.id}`}
                className={cn("group relative gap-0 overflow-hidden p-0 transition-transform duration-300 hover:-translate-y-0.5", recommended && "!shadow-[inset_0_1px_0_#ffffff14,0_0_0_1px_#7170ff55,0_0_40px_-12px_#7170ff99]")}
              >
                <div
                  className="relative flex min-h-44 flex-col justify-between gap-3 overflow-hidden border-b border-ink/[0.06] p-5"
                  style={{ background: "var(--surface)" }}
                >
                  <div className="bg-dots absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
                  <div className="relative flex items-start justify-between">
                    <ScenarioIcon id={s.id} className="size-11 rounded-xl [&_svg]:size-5" />
                    {recommended && (
                      <span className="flex items-center gap-1 rounded-full bg-[#7170ff]/20 px-2 py-0.5 text-[13px] font-medium text-brand-text-2 ring-1 ring-[#7170ff]/40">
                        <Sparkles className="size-3" /> Recommended
                      </span>
                    )}
                  </div>
                  <div className="glass relative rounded-xl px-3.5 py-2.5 transition-transform duration-300 group-hover:-translate-y-0.5">
                    <p className="text-[13px] font-medium text-[var(--text-4)]">{cap(s.aiRole)}</p>
                    <p className="mt-0.5 text-[13px] leading-snug text-[var(--text-2)]">&ldquo;{s.openingLine}&rdquo;</p>
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-4 p-5">
                  <div>
                    <h3 className="text-[16px] font-semibold tracking-[-0.01em]">{s.title}</h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-3)]">{s.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="chip"><Clock className="size-3" /> ~{s.defaultDurationMin} min</span>
                    {s.focusSkills.map((k) => (
                      <span key={k} className={cn("chip", focus?.key === k && "border-[#7170ff]/40 bg-[#7170ff]/10 text-brand-text-2")}>{cap(k)}</span>
                    ))}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-ink/[0.06] pt-4">
                    <p className="text-[13px] text-[var(--text-4)]">
                      {done.length ? (
                        <>
                          {done.length} call{done.length === 1 ? "" : "s"} · best <span className="font-medium text-[var(--text-2)]">{best}</span>
                        </>
                      ) : (
                        "Not tried yet"
                      )}
                    </p>
                    <StartButton scenarioId={s.id} size="sm" variant={recommended ? "default" : "secondary"} className="w-auto [&_button]:h-8 [&_button]:px-3.5" label="Start" />
                  </div>
                </div>
              </Card>
            );
          })}
        </section>

        {placement && (
          <Card className="relative flex-row flex-wrap items-center gap-5 overflow-hidden p-5 md:p-6" style={{ background: "radial-gradient(ellipse 50% 120% at 0% 50%, #2dd4bf1f, transparent 70%), var(--card-fill)" }}>
            <ScenarioIcon id={PLACEMENT_ID} className="size-11 rounded-xl [&_svg]:size-5" />
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-semibold">{profile?.englishLevel ? "Check your level again" : "Not sure of your level?"}</h3>
              <p className="mt-1 text-[13px] text-[var(--text-3)]">
                A {placement.defaultDurationMin}-minute level check. Six short questions, then the coach adjusts to you.
                {profile?.englishLevel && <> You&apos;re at <span className="text-[var(--text-2)]">{profile.englishLevel}</span> now.</>}
              </p>
            </div>
            <StartButton scenarioId={PLACEMENT_ID} size="default" variant="secondary" label="Take the level check" className="w-full sm:w-auto" />
          </Card>
        )}
      </div>
    </>
  );
}
