import { Clock, Target } from "lucide-react";
import { LoadError } from "@/components/app/load-error";
import { PageHeader, PageTitle } from "@/components/app/page-header";
import { Card } from "@/components/ui/card";
import { PLACEMENT_ID } from "@/lib/levels";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { dashboardStats } from "@/lib/stats";
import { loadDashboardData } from "../data";
import { PageBody } from "../panel";
import { ScenarioIcon } from "../scenario-icon";
import { StartButton } from "../start-button";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const metadata = { title: "Practice" };

export default async function PracticePage() {
  const [{ scenarios, allScenarios, sessions, profile, error }, timeZone] = await Promise.all([
    loadDashboardData(),
    learnerTimeZone(),
  ]);

  if (error) {
    return (
      <>
        <PageHeader title="Practice" />
        <PageBody>
          <LoadError />
        </PageBody>
      </>
    );
  }

  const { focus } = dashboardStats(sessions, timeZone);
  const placement = allScenarios.find((s) => s.id === PLACEMENT_ID);
  const primary = scenarios.find((s) => focus && s.focusSkills.includes(focus.key)) ?? scenarios[0];

  return (
    <>
      <PageHeader title="Practice" />
      <PageBody>
        <PageTitle
          title="Choose a scenario"
          description="The AI stays in role for the whole call. Speak naturally and get a full report when you hang up."
        >
          {focus && (
            <p className="flex items-center gap-1.5 text-[14px] text-[var(--text-2)]">
              <Target className="icon text-[var(--tone-orange)]" /> Working on{" "}
              <span className="font-medium text-foreground">{focus.label.toLowerCase()}</span>
            </p>
          )}
        </PageTitle>

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {scenarios.map((s) => {
            const recommended = !!focus && s.focusSkills.includes(focus.key);
            const done = sessions.filter((x) => x.scenarioId === s.id && x.status === "completed" && x.report);
            const best = done.length ? Math.max(...done.map((x) => x.report!.scores.overall)) : null;

            return (
              <Card key={s.id} data-name={`scenario-${s.id}`} className="gap-4 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <ScenarioIcon id={s.id} />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[16px] leading-5 font-medium">{s.title}</h3>
                    <p className="mt-0.5 flex h-[22px] items-center gap-1 text-[13px] text-[var(--text-3)]">
                      <Clock className="size-3.5" strokeWidth={1.5} /> ~{s.defaultDurationMin} min
                      {recommended && (
                        <span className="pill ml-1.5" data-tone="track">
                          Recommended
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <p className="text-[14px] leading-relaxed text-[var(--text-2)] md:min-h-[69px]">{s.description}</p>

                <div className="column flex-1">
                  <div className="item flex-1 px-3.5 py-3">
                    <p className="text-[13px] text-[var(--text-3)]">{cap(s.aiRole)}</p>
                    <p className="mt-0.5 text-[14px] leading-snug">&ldquo;{s.openingLine}&rdquo;</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {s.focusSkills.map((k) => (
                    <span key={k} className="pill" data-tone={focus?.key === k ? "wait" : undefined}>
                      {cap(k)}
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
                  <p className="text-[13px] text-[var(--text-3)]">
                    {done.length ? (
                      <>
                        {done.length} call{done.length === 1 ? "" : "s"} · best{" "}
                        <span className="font-medium text-foreground">{best}</span>
                      </>
                    ) : (
                      "Not tried yet"
                    )}
                  </p>
                  <StartButton
                    scenarioId={s.id}
                    size="default"
                    variant={s === primary ? "default" : "secondary"}
                    className="w-auto"
                    label="Start"
                  />
                </div>
              </Card>
            );
          })}

          {placement && (
            <Card className="gap-4 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <ScenarioIcon id={PLACEMENT_ID} />
                <div>
                  <h3 className="text-[16px] leading-5 font-medium">
                    {profile?.englishLevel ? "Check your level again" : "Not sure of your level?"}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-[13px] text-[var(--text-3)]">
                    <Clock className="size-3.5" strokeWidth={1.5} /> {placement.defaultDurationMin} min
                  </p>
                </div>
              </div>
              <p className="text-[14px] leading-relaxed text-[var(--text-2)]">
                A {placement.defaultDurationMin}-minute level check. Six short questions, then the coach adjusts to you.
              </p>
              {profile?.englishLevel && (
                <p className="text-[14px] text-[var(--text-2)]">
                  You&apos;re at <span className="font-medium text-foreground">{profile.englishLevel}</span> now.
                </p>
              )}
              <div className="mt-auto border-t border-[var(--line)] pt-4">
                <StartButton
                  scenarioId={PLACEMENT_ID}
                  size="default"
                  variant="secondary"
                  label="Take the level check"
                />
              </div>
            </Card>
          )}
        </section>
      </PageBody>
    </>
  );
}
