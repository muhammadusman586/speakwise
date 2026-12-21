import { Check, Flame } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { StartButton } from "./start-button";

/** Three minutes a day on the top tip from the latest report. */
export function DrillCard({ focus, doneToday, streak }: { focus: string | null; doneToday: boolean; streak: number }) {
  return (
    <Card data-name="drill">
      <CardHeader>
        <CardDescription className="flex items-center gap-2 text-[12.5px] font-medium text-[#c2410c] dark:text-[#fdba74]">
          <Flame className="size-3.5" /> Daily drill · 3 min
        </CardDescription>
        <CardTitle className="text-[16px] font-semibold">{doneToday ? "Done for today" : "Today's drill"}</CardTitle>
        <CardAction
          className={cn(
            "rounded-full px-2 py-0.5 text-[11.5px] font-medium tabular-nums ring-1",
            streak > 0 ? "bg-orange-400/10 text-orange-700 ring-orange-400/30 dark:text-orange-300" : "text-[var(--text-3)] ring-ink/10",
          )}
        >
          {streak > 0 ? `${streak}-day streak` : "No streak yet"}
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="rounded-lg border border-ink/[0.08] bg-ink/[0.03] px-3 py-2.5">
          <p className="text-[11px] font-medium text-[var(--text-3)]">{focus ? "From your last report" : "Focus"}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed">{focus ?? "Answer in three parts: your point, one example, and the result."}</p>
        </div>
        <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[var(--text-3)]">
          {doneToday ? (
            <>
              <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" /> Nice. Come back tomorrow to keep the streak, or go again now.
            </>
          ) : (
            "A short call with quick questions on just this one thing. It ends on its own after three minutes."
          )}
        </p>
        <StartButton className="mt-auto" scenarioId="daily-drill" label={doneToday ? "Drill again" : "Start 3-minute drill"} size="default" variant={doneToday ? "outline" : "default"} />
      </CardContent>
    </Card>
  );
}
