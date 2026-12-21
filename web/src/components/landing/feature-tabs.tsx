"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface FeatureItem {
  tab: string;
  icon: React.ReactNode;
  title: string;
  text: string;
  visual: React.ReactNode;
}

/** How long each tab shows before moving on, until the visitor picks one. */
const STEP_MS = 7000;

export function FeatureTabs({ items }: { items: FeatureItem[] }) {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  const [seen, setSeen] = useState(false);
  const [entered, setEntered] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  // Only rotate while the section is on screen, and never for people who asked for less motion.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        setSeen(!!e?.isIntersecting);
        if (e?.isIntersecting) setEntered(true);
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const running = auto && seen && !hover;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setActive((i) => (i + 1) % items.length), STEP_MS);
    return () => clearTimeout(t);
  }, [running, active, items.length]);

  // On phones the tab row scrolls sideways; keep the active tab in view without moving the page.
  useEffect(() => {
    const tab = tabs.current[active];
    const row = tab?.parentElement;
    if (tab && row) row.scrollTo({ left: tab.offsetLeft - 16, behavior: "smooth" });
  }, [active]);

  function pick(i: number) {
    setAuto(false);
    setActive(i);
  }

  function onKey(e: React.KeyboardEvent) {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = (active + d + items.length) % items.length;
    pick(i);
    tabs.current[i]?.focus();
  }

  const item = items[active]!;
  return (
    <div ref={root} data-shown={entered || undefined} className="reveal mt-12" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div
        role="tablist"
        aria-label="Features"
        onKeyDown={onKey}
        className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {items.map((f, i) => (
          <button
            key={f.tab}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            role="tab"
            id={`feature-tab-${i}`}
            aria-selected={i === active}
            aria-controls="feature-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => pick(i)}
            className={cn(
              "relative flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-[10px] border px-4 text-[14px] transition-colors",
              i === active ? "border-ink/15 bg-card text-foreground" : "border-transparent text-[var(--text-3)] hover:bg-card/60 hover:text-foreground",
            )}
          >
            <span className="[&>svg]:size-4 [&>svg]:opacity-70">{f.icon}</span>
            {f.tab}
            {i === active && running && (
              <span
                key={`${active}-run`}
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-emerald-500/70"
                style={{ animation: `tab-progress ${STEP_MS}ms linear both` }}
              />
            )}
          </button>
        ))}
      </div>

      <div
        key={active}
        role="tabpanel"
        id="feature-panel"
        aria-labelledby={`feature-tab-${active}`}
        className="animate-fade-swap mt-5 grid gap-5 md:grid-cols-[0.9fr_1fr]"
      >
        <div className="glow flex flex-col justify-center rounded-[10px] border bg-card p-8 sm:p-10">
          <h3 className="text-[28px] font-medium tracking-tight sm:text-[30px]">{item.title}</h3>
          <p className="mt-3 max-w-md text-[16px] leading-relaxed text-muted-foreground">{item.text}</p>
        </div>
        {item.visual}
      </div>
    </div>
  );
}
