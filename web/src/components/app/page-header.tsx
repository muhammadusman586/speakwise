import Link from "next/link";
import { Flame, History, Mic, NotebookPen } from "lucide-react";
import { Logo } from "@/components/landing/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./account-menu";

const nav = [
  { href: "/dashboard", label: "Practice", icon: Mic },
  { href: "/dashboard/history", label: "History", icon: History },
  { href: "/dashboard/notebook", label: "Notebook", icon: NotebookPen },
];

export function PageHeader({ title, onboarding = false, streak = 0 }: { title: string; onboarding?: boolean; streak?: number }) {
  return (
    <header className="sticky top-0 z-20 border-b border-ink/[0.08] bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:px-6">
        <Logo />
        <h1 className="sr-only">{title}</h1>
        {!onboarding && (
          <nav aria-label="Main" className="fixed inset-x-0 bottom-0 flex justify-around border-t bg-background pb-[env(safe-area-inset-bottom)] md:static md:gap-1 md:border-0 md:pb-0">
            {nav.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={label === title ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[13px] font-medium md:h-10 md:flex-row md:gap-2 md:rounded-lg md:px-3 md:text-sm",
                  label === title ? "text-brand-text md:bg-accent" : "text-[var(--text-2)] hover:bg-accent",
                )}
              >
                <Icon className="size-5 md:size-4" /> {label}
              </Link>
            ))}
          </nav>
        )}
        <div className="flex shrink-0 items-center gap-3">
          {!onboarding && streak > 0 && (
            <span className="flex items-center gap-1 text-sm font-medium" title={`${streak}-day streak`}>
              <Flame className="size-4 text-orange-700 dark:text-orange-300" />{streak}<span className="sr-only">-day streak</span>
            </span>
          )}
          <ThemeToggle />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
