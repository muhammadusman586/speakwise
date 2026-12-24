"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { moveRadio } from "@/lib/radio-keys";
import { cn } from "@/lib/utils";

type Theme = "light" | "dark" | "system";

const options: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

function apply(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const getTheme = () => (localStorage.getItem("theme") as Theme) || "dark";

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore<Theme | null>(subscribe, getTheme, () => null);

  useEffect(() => {
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  function choose(next: Theme) {
    localStorage.setItem("theme", next);
    apply(next);
    listeners.forEach((fn) => fn());
  }

  return (
    <>
    <button
      type="button"
      aria-label="Switch theme"
      onClick={() => choose(document.documentElement.classList.contains("dark") ? "light" : "dark")}
      className="flex size-11 items-center justify-center rounded-full text-[var(--text-2)] md:hidden"
    >
      <Sun className="hidden size-5 dark:block" />
      <Moon className="size-5 dark:hidden" />
    </button>
    <div role="radiogroup" aria-label="Theme" onKeyDown={(e) => moveRadio(e)?.click()} className={cn("hidden items-center gap-0.5 rounded-full md:flex p-0.5 ring-1 ring-ink/[0.08] bg-ink/[0.03]", className)}>
      {options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          tabIndex={theme === value || (!theme && value === "dark") ? 0 : -1}
          aria-label={label}
          title={label}
          onClick={() => choose(value)}
          className={cn(
            "flex size-6 items-center justify-center rounded-full text-[var(--text-4)] transition-colors hover:text-foreground",
            theme === value && "bg-card text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_#0000001a]",
          )}
        >
          <Icon className="size-3.5" />
        </button>
      ))}
    </div>
    </>
  );
}
