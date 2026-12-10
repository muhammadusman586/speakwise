import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { PracticeSession, Scenario } from "@/lib/api";
import { scoreTone } from "@/lib/stats";
import { cn } from "@/lib/utils";

const statusLabel: Record<PracticeSession["status"], string> = {
  created: "Not started",
  in_progress: "Unfinished",
  completed: "Completed",
};

const minutes = (sec: number) => (sec < 60 ? `${Math.round(sec)}s` : `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`);

export function SessionTable({ sessions, scenarios }: { sessions: PracticeSession[]; scenarios: Scenario[] }) {
  const titleFor = (id: string) => scenarios.find((s) => s.id === id)?.title ?? id;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-4">Scenario</TableHead>
          <TableHead className="hidden sm:table-cell">Date</TableHead>
          <TableHead className="hidden md:table-cell text-right">Speaking</TableHead>
          <TableHead className="hidden md:table-cell text-right">Fillers/min</TableHead>
          <TableHead className="text-right">Score</TableHead>
          <TableHead className="w-10" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {sessions.map((s) => {
          const href = s.status === "completed" ? `/sessions/${s.id}` : `/practice/${s.id}`;
          const r = s.report;
          return (
            <TableRow key={s.id} className="group relative">
              <TableCell className="pl-4">
                <Link href={href} className="after:absolute after:inset-0">
                  <span className="font-medium">{titleFor(s.scenarioId)}</span>
                  <span className="block text-xs text-muted-foreground">{s.targetRole}</span>
                </Link>
              </TableCell>
              <TableCell className="hidden sm:table-cell text-muted-foreground tabular-nums">
                {new Date(s.createdAt).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
              </TableCell>
              <TableCell className="hidden md:table-cell text-right tabular-nums">{r ? minutes(r.metrics.speakingTimeSec) : "—"}</TableCell>
              <TableCell className="hidden md:table-cell text-right tabular-nums">{r ? r.metrics.fillers.perMinute.toFixed(1) : "—"}</TableCell>
              <TableCell className="text-right">
                {r ? (
                  <span className={cn("font-semibold tabular-nums", scoreTone(r.scores.overall))}>{r.scores.overall}</span>
                ) : (
                  <Badge variant="outline">{statusLabel[s.status]}</Badge>
                )}
              </TableCell>
              <TableCell>
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
