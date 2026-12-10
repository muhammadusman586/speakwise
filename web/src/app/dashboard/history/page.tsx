import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { dashboardStats } from "@/lib/stats";
import { ApiError } from "../api-error";
import { loadDashboardData } from "../data";
import { SessionTable } from "../session-table";

export default async function HistoryPage() {
  const { allScenarios: scenarios, sessions, error } = await loadDashboardData();
  const s = dashboardStats(sessions);
  const all = [...sessions].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  return (
    <>
      <PageHeader title="History" />
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">All sessions</h2>
          <p className="text-sm text-muted-foreground">
            {s.completed} completed · {s.unfinished} unfinished{s.avgScore !== null ? ` · average score ${s.avgScore}` : ""}
          </p>
        </div>
        <ApiError message={error} />
        <Card className="pb-0">
          <CardHeader>
            <CardTitle>Every call</CardTitle>
            <CardDescription>Completed calls open their report; unfinished ones open the call again.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            {all.length ? (
              <SessionTable sessions={all} scenarios={scenarios} />
            ) : (
              <p className="px-4 pb-6 text-sm text-muted-foreground">No sessions yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
