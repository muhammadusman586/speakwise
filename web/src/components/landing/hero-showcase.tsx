"use client";

import { useState } from "react";
import { Code2, Mic } from "lucide-react";
import { cn } from "@/lib/utils";

/** The hero's product shot, with a switch between the speaking coach and the code mentor. */
export function HeroShowcase({ speaking, coding }: { speaking: React.ReactNode; coding: React.ReactNode }) {
  const [mode, setMode] = useState<"speaking" | "coding">("speaking");
  const options = [
    { id: "speaking" as const, label: "Speaking", icon: Mic },
    { id: "coding" as const, label: "Coding", icon: Code2 },
  ];
  return (
    <div className="flex flex-col items-center">
      <div role="tablist" aria-label="Show the product" className="mb-6 flex rounded-full border border-ink/10 bg-ink/[0.03] p-1 backdrop-blur">
        {options.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={mode === id}
            aria-controls="hero-shot"
            onClick={() => setMode(id)}
            className={cn(
              "flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] transition-colors",
              mode === id ? "bg-card text-foreground shadow-sm ring-1 ring-ink/10" : "text-[var(--text-3)] hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>
      <div id="hero-shot" role="tabpanel" key={mode} className="animate-fade-swap w-full">
        {mode === "speaking" ? speaking : coding}
      </div>
    </div>
  );
}
