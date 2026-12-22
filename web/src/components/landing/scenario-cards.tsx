"use client";

import { useState } from "react";
import { Briefcase, Code2, GraduationCap, Handshake, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

const scenarios = [
  { label: "Job interview", role: "Hiring manager", icon: Briefcase, question: "Walk me through a project you're proud of.", skills: ["STAR", "Confidence"] },
  { label: "Client call", role: "International client", icon: Handshake, question: "The release slipped again. What happened?", skills: ["Clarity", "Pushback"] },
  { label: "Viva", role: "Examiner", icon: GraduationCap, question: "Why this dataset over a larger one?", skills: ["Structure", "Pauses"] },
  { label: "Technical interview", role: "Senior engineer", icon: Code2, question: "Before you code, how would you approach it?", skills: ["Think aloud", "Complexity"] },
];

/** Each card flips on hover, focus or tap to show a question that character asks. */
export function ScenarioCards() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-4 lg:grid-cols-4">
      {scenarios.map(({ icon: Icon, ...s }, n) => (
        <button
          key={s.label}
          type="button"
          aria-pressed={open === n}
          aria-label={`${s.label}. The AI plays ${s.role} and asks: ${s.question}`}
          onClick={() => setOpen(open === n ? null : n)}
          className="flip group h-[156px] sm:h-[200px] text-left [perspective:1000px]"
        >
          <span data-open={open === n || undefined} className="flip-inner relative block size-full">
            <span className="flip-face glow absolute inset-0 flex flex-col rounded-[10px] border bg-card p-4 sm:p-6">
              <Icon className="size-5 text-primary" />
              <span className="mt-auto text-[17px] font-medium sm:text-[20px] tracking-tight">{s.label}</span>
              <span className="mt-1 flex items-center justify-between text-[13px] text-muted-foreground">
                AI plays {s.role.toLowerCase()}
                <RotateCw className="size-3.5 opacity-60" />
              </span>
            </span>
            <span className="flip-face flip-back absolute inset-0 flex flex-col rounded-[10px] border border-primary/30 bg-card p-4 sm:p-6">
              <span className="font-mono text-[11px] text-primary">{s.role}</span>
              <span className="mt-3 font-heading text-[15px] leading-snug sm:text-[18px] font-medium tracking-tight">“{s.question}”</span>
              <span className="mt-auto hidden gap-2 sm:flex">
                {s.skills.map((k) => (
                  <span key={k} className={cn("rounded-md border bg-background px-2 py-0.5 text-[12px]")}>{k}</span>
                ))}
              </span>
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
