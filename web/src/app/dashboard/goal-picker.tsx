"use client";

import { Check, ChevronRight } from "lucide-react";
import { goals, type Goal } from "@/lib/goals";
import { cn } from "@/lib/utils";
import { ScenarioIcon } from "./scenario-icon";
import { useStartPractice } from "./start-button";

export function GoalPicker({ saved }: { saved: Goal | null }) {
  const { start, busy, error } = useStartPractice();

  return (
    <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12 md:pb-28">
      <h2 className="mb-5 text-balance text-[22px] leading-tight font-semibold tracking-[-0.4px]">
        What do you want to practise?
      </h2>
      <div className="column">
        {goals.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            disabled={busy !== null}
            aria-pressed={saved === id}
            onClick={() => start(id, true)}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-[10px] border bg-card p-3 pr-4 text-left text-[15px] font-medium transition-colors hover:border-[var(--line-deep)] focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-wait",
              saved === id ? "border-primary" : "border-[var(--line)]",
            )}
          >
            <ScenarioIcon id={id} />
            {busy === id ? "Starting…" : label}
            {saved === id ? (
              <Check className="ml-auto size-4 text-brand-text" />
            ) : (
              <ChevronRight className="ml-auto size-4 text-[var(--text-3)]" />
            )}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Couldn’t start. Try again.
        </p>
      )}
    </section>
  );
}
