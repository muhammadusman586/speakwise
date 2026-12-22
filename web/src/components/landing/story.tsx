"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

export interface StoryStep {
  title: string;
  text: string;
  visual: React.ReactNode;
}

/**
 * Scroll story: on wide screens the screen stays pinned while the steps scroll past it, and the
 * screen changes to match the step in the middle of the view. On phones each step shows its own screen.
 */
export function Story({ steps }: { steps: StoryStep[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className="mt-8 grid gap-10 sm:mt-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
      <div className="flex flex-col gap-12 lg:gap-0">
        {steps.map((s, n) => (
          <div
            key={s.title}
            ref={(el) => {
              refs.current[n] = el;
            }}
            data-step={n}
            className="flex flex-col justify-center lg:min-h-[62vh]"
          >
            <div className={cn("transition-opacity duration-500", n === active ? "lg:opacity-100" : "lg:opacity-35")}>
              <span className="font-mono text-[12px] text-primary">0{n + 1}</span>
              <h3 className="mt-2 text-[24px] font-medium tracking-tight sm:text-[34px]">{s.title}</h3>
              <p className="mt-2 max-w-sm text-[16px] leading-relaxed text-muted-foreground">{s.text}</p>
              <div className="mt-4 lg:hidden">
                <Reveal>{s.visual}</Reveal>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden lg:block">
        <div className="sticky top-[calc(50vh-200px)]">
          <div className="mb-4 flex gap-1.5" aria-hidden>
            {steps.map((s, n) => (
              <span key={s.title} className={cn("h-1 flex-1 rounded-full transition-colors duration-500", n <= active ? "bg-primary" : "bg-ink/10")} />
            ))}
          </div>
          <div key={active} className="reveal animate-fade-swap" data-shown aria-live="polite">
            {steps[active]!.visual}
          </div>
        </div>
      </div>
    </div>
  );
}
