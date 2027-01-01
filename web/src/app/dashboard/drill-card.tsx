import { Check, Timer } from "lucide-react";
import { Panel } from "./panel";
import { StartButton } from "./start-button";

export function DrillCard({ focus, doneToday, streak }: { focus: string | null; doneToday: boolean; streak: number }) {
  return (
    <Panel
      name="drill"
      title={
        <span className="flex items-center gap-2">
          <Timer className="icon text-[var(--tone-orange)]" /> {doneToday ? "Done for today" : "Today's drill"}
        </span>
      }
      description="Daily drill · 3 min"
      action={
        <span className="pill" data-tone={streak > 0 ? "wait" : undefined}>
          {streak > 0 ? `${streak}-day streak` : "No streak yet"}
        </span>
      }
    >
      <div className="column flex-1">
        <div className="item flex-1">
          <p className="text-[13px] text-[var(--text-3)]">{focus ? "From your last report" : "Focus"}</p>
          <p className="mt-1 text-[14px] leading-relaxed">
            {focus ?? "Answer in three parts: your point, one example, and the result."}
          </p>
        </div>
      </div>
      <p className="flex items-start gap-2 text-[13px] leading-relaxed text-[var(--text-3)]">
        {doneToday ? (
          <>
            <Check className="mt-0.5 size-4 shrink-0 text-[var(--ok-text)]" /> Nice. Come back tomorrow to keep the
            streak, or go again now.
          </>
        ) : (
          "A short call with quick questions on just this one thing. It ends on its own after three minutes."
        )}
      </p>
      <StartButton
        scenarioId="daily-drill"
        label={doneToday ? "Drill again" : "Start 3-minute drill"}
        size="default"
        variant="outline"
      />
    </Panel>
  );
}
