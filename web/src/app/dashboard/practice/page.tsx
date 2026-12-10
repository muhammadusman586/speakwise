import { Briefcase, GraduationCap, Handshake, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { dashboardStats } from "@/lib/stats";
import { ApiError } from "../api-error";
import { loadDashboardData } from "../data";
import { StartButton } from "../start-button";

const icons: Record<string, LucideIcon> = { interview: Briefcase, client: Handshake, viva: GraduationCap };
const iconFor = (id: string) => Object.entries(icons).find(([k]) => id.includes(k))?.[1] ?? Briefcase;

export default async function PracticePage() {
  const { scenarios, sessions, error } = await loadDashboardData();
  const { weakest } = dashboardStats(sessions);

  return (
    <>
      <PageHeader title="Practice" />
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Choose a scenario</h2>
          <p className="text-sm text-muted-foreground">
            The AI stays in role for the whole call. Speak naturally; you get a full report when you hang up.
          </p>
        </div>
        <ApiError message={error} />
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {scenarios.map((s) => {
            const Icon = iconFor(s.id);
            const recommended = weakest && s.focusSkills.includes(weakest.key);
            const done = sessions.filter((x) => x.scenarioId === s.id && x.status === "completed").length;
            return (
              <Card key={s.id} className={recommended ? "ring-2 ring-primary/40" : undefined}>
                <CardHeader>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-5" />
                    </span>
                    {recommended && <Badge>Recommended</Badge>}
                  </div>
                  <CardTitle className="text-lg">{s.title}</CardTitle>
                  <CardDescription>{s.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Badge variant="secondary">AI plays: {s.aiRole}</Badge>
                  <Badge variant="outline">~{s.defaultDurationMin} min</Badge>
                  {s.focusSkills.map((k) => (
                    <Badge key={k} variant="outline" className="capitalize">{k}</Badge>
                  ))}
                </CardContent>
                <CardFooter className="mt-auto flex-col items-stretch gap-2 border-t pt-4">
                  <StartButton scenarioId={s.id} />
                  <p className="text-center text-xs text-muted-foreground">
                    {done ? `You've done this ${done} time${done === 1 ? "" : "s"}` : "Not tried yet"}
                  </p>
                </CardFooter>
              </Card>
            );
          })}
        </section>
      </div>
    </>
  );
}
