"use client";

import { ChevronRight, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Scenario } from "@/lib/api";
import type { DashboardStats } from "@/lib/stats";
import { ScenarioIcon } from "./scenario-icon";
import { useStartPractice } from "./start-button";

type Option = Pick<Scenario, "id" | "title" | "defaultDurationMin">;

export function PracticeOptions({ next, others, focus }: { next: Option; others: Option[]; focus: DashboardStats["focus"] }) {
  const { start, busy, error } = useStartPractice();

  return (
    <>
      <Card className="gap-5 p-5 md:flex-row md:items-center md:justify-between md:p-8">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-2)]">
            <ScenarioIcon id={next.id} className="size-7" /> Next call · {next.defaultDurationMin} min
          </div>
          <h2 className="title mt-3 text-[30px] leading-tight md:text-4xl">{next.title}</h2>
          <p className="mt-2 text-[15px] text-[var(--text-2)]">
            {focus ? <>Focus on <strong className="font-medium text-brand-text">{focus.label.toLowerCase()}</strong> · {focus.hint}</> : "Give one example with your answer."}
          </p>
        </div>
        <Button className="btn-brand min-h-11 px-6 text-[15px]" onClick={() => start(next.id)} disabled={!!busy}>
          <Mic /> {busy === next.id ? "Starting…" : "Start"}
        </Button>
      </Card>
      {error && <p role="alert" className="mt-4 text-sm text-danger-text">Couldn’t start. Try again.</p>}
      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold">Or choose another</h2>
        <ul className="divide-y border-y">
          {others.map((scenario) => (
            <li key={scenario.id}>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => start(scenario.id)}
                className="flex min-h-16 w-full cursor-pointer items-center gap-3 py-3 text-left text-[15px] font-medium hover:text-brand-text focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-wait"
              >
                <ScenarioIcon id={scenario.id} />
                {scenario.title}
                <span className="ml-auto shrink-0 text-[13px] font-normal text-[var(--text-2)]">
                  {busy === scenario.id ? "Starting…" : `${scenario.defaultDurationMin} min`}
                </span>
                <ChevronRight className="size-4 shrink-0 text-[var(--text-3)]" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
