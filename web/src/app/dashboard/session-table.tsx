import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PracticeSession, Scenario } from "@/lib/api";
import { DeleteCall } from "@/components/app/delete-call";
import { duration } from "@/lib/duration";
import { scoreTone } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { ScenarioIcon } from "./scenario-icon";

const statusLabel: Record<PracticeSession["status"], string> = {
  created: "Not started",
  in_progress: "Unfinished",
  ending: "Ended",
  completed: "Ended",
};


export function SessionTable({ sessions, scenarios, timeZone, deletable = false }: { deletable?: boolean; timeZone: string; sessions: PracticeSession[]; scenarios: Scenario[] }) {
  const titleFor = (id: string) => scenarios.find((s) => s.id === id)?.title ?? id;

  return (
    <Table>
      <TableHeader>
        <TableRow className="border-ink/[0.06] hover:bg-transparent [&>th]:h-9 [&>th]:text-[13px] [&>th]:font-medium [&>th]:text-[var(--text-4)]">
          <TableHead className="pl-4">Scenario</TableHead>
          <TableHead className="hidden sm:table-cell">Date</TableHead>
          <TableHead className="hidden md:table-cell text-right">Speaking</TableHead>
          <TableHead className="hidden md:table-cell text-right">Fillers/min</TableHead>
          <TableHead className="text-right">Score</TableHead>
          <TableHead className="w-10"><span className="sr-only">Action</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sessions.map((s) => {
          const href = s.status === "completed" || s.status === "ending" ? `/sessions/${s.id}` : `/practice/${s.id}`;
          const r = s.report;
          return (
            <TableRow key={s.id} className="group relative has-[[data-deleting-call]]:hidden border-ink/[0.06] hover:bg-ink/[0.025]">
              <TableCell className="pl-4 whitespace-normal [overflow-wrap:anywhere]">
                <Link href={href} className="flex min-h-11 items-center gap-3 after:absolute after:inset-0">
                  <ScenarioIcon id={s.scenarioId} className="size-8" />
                  <span>
                    <span className="text-[13px] font-medium">{titleFor(s.scenarioId)}</span>
                    {s.targetRole && (<span className="block text-[13px] text-[var(--text-3)]">{s.targetRole}</span>)}
                  </span>
                </Link>
              </TableCell>
              <TableCell className="hidden sm:table-cell text-[13px] text-[var(--text-3)] tabular-nums">
                {new Date(s.createdAt).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone })}
              </TableCell>
              <TableCell className="hidden md:table-cell text-right tabular-nums">{r ? duration(r.metrics.speakingTimeSec) : "—"}</TableCell>
              <TableCell className="hidden md:table-cell text-right tabular-nums">{r ? r.metrics.fillers.perMinute.toFixed(1) : "—"}</TableCell>
              <TableCell className="text-right">
                {r ? (
                  <span className={cn("inline-flex min-w-9 justify-center rounded-md bg-ink/[0.04] px-2 py-0.5 text-[13px] font-semibold tabular-nums ring-1 ring-ink/[0.08]", scoreTone(r.scores.overall))}>{r.scores.overall}</span>
                ) : (
                  <span className="rounded-full border border-ink/10 px-2 py-0.5 text-[13px] text-[var(--text-3)]">{statusLabel[s.status]}</span>
                )}
              </TableCell>
              <TableCell>
                {deletable ? <DeleteCall sessionId={s.id} /> : <ChevronRight className="size-4 text-[var(--text-4)] transition-transform group-hover:translate-x-0.5" />}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
