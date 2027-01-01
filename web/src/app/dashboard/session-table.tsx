import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PracticeSession, Scenario } from "@/lib/api";
import { DeleteCall } from "@/components/app/delete-call";
import { duration } from "@/lib/duration";
import { scorePill } from "@/lib/stats";
import { ScenarioIcon } from "./scenario-icon";

const statusLabel: Record<PracticeSession["status"], string> = {
  created: "Not started",
  in_progress: "Unfinished",
  ending: "Ended",
  completed: "Ended",
};

export function SessionTable({
  sessions,
  scenarios,
  timeZone,
  deletable = false,
}: {
  deletable?: boolean;
  timeZone: string;
  sessions: PracticeSession[];
  scenarios: Scenario[];
}) {
  const titleFor = (id: string) => scenarios.find((s) => s.id === id)?.title ?? id;

  return (
    <Table>
      <TableHeader>
        <TableRow className="border-[var(--line)] hover:bg-transparent [&>th]:h-9 [&>th]:text-[13px] [&>th]:font-medium [&>th]:text-[var(--text-3)]">
          <TableHead className="pl-4 sm:pl-5">Scenario</TableHead>
          <TableHead className="hidden sm:table-cell">Date</TableHead>
          <TableHead className="hidden md:table-cell text-right">Speaking</TableHead>
          <TableHead className="hidden md:table-cell text-right">Fillers/min</TableHead>
          <TableHead className="text-right">Score</TableHead>
          <TableHead className="w-10">
            <span className="sr-only">Action</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sessions.map((s) => {
          const href = s.status === "completed" || s.status === "ending" ? `/sessions/${s.id}` : `/practice/${s.id}`;
          const r = s.report;
          return (
            <TableRow
              key={s.id}
              className="group relative has-[[data-deleting-call]]:hidden border-[var(--line)] hover:bg-[var(--column)]"
            >
              <TableCell className="pl-4 sm:pl-5 whitespace-normal [overflow-wrap:anywhere]">
                <Link href={href} className="flex min-h-11 items-center gap-3 after:absolute after:inset-0">
                  <ScenarioIcon id={s.scenarioId} className="size-8" />
                  <span>
                    <span className="text-[14px] font-medium">{titleFor(s.scenarioId)}</span>
                    {s.targetRole && <span className="block text-[13px] text-[var(--text-3)]">{s.targetRole}</span>}
                  </span>
                </Link>
              </TableCell>
              <TableCell className="hidden sm:table-cell text-[13px] text-[var(--text-3)] tabular-nums">
                {new Date(s.createdAt).toLocaleString("en-PK", {
                  day: "numeric",
                  month: "short",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone,
                })}
              </TableCell>
              <TableCell className="hidden md:table-cell text-right tabular-nums">
                {r ? duration(r.metrics.speakingTimeSec) : "—"}
              </TableCell>
              <TableCell className="hidden md:table-cell text-right tabular-nums">
                {r ? r.metrics.fillers.perMinute.toFixed(1) : "—"}
              </TableCell>
              <TableCell className="text-right">
                {r ? (
                  <span className="pill min-w-8 justify-center tabular-nums" data-tone={scorePill(r.scores.overall)}>
                    {r.scores.overall}
                  </span>
                ) : (
                  <span className="pill">{statusLabel[s.status]}</span>
                )}
              </TableCell>
              <TableCell>
                {deletable ? (
                  <DeleteCall sessionId={s.id} />
                ) : (
                  <ChevronRight className="size-4 text-[var(--text-4)] transition-transform group-hover:translate-x-0.5" />
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
