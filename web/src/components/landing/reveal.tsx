"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Calls back once, the first time the element scrolls into view. */
export function useInView<T extends Element>(threshold = 0.25) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return { ref, inView };
}

/** Fades its children up the first time they scroll into view. Children marked `.step-in` follow in turn. */
export function Reveal({ className, children, as: Tag = "div" }: { className?: string; children: React.ReactNode; as?: "div" | "section" }) {
  const { ref, inView } = useInView<HTMLDivElement>(0.15);
  return (
    <Tag ref={ref} data-shown={inView || undefined} className={cn("reveal", className)}>
      {children}
    </Tag>
  );
}

/** Counts up from `from` to `to` once it scrolls into view. */
export function CountUp({ from = 0, to, ms = 1100, className }: { from?: number; to: number; ms?: number; className?: string }) {
  const { ref, inView } = useInView<HTMLSpanElement>(0.5);
  const [v, setV] = useState(from);
  useEffect(() => {
    if (!inView) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = requestAnimationFrame(() => setV(to));
      return () => cancelAnimationFrame(t);
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, from, to, ms]);
  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {v}
    </span>
  );
}
