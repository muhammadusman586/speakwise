import { ChevronRight } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b border-ink/[0.06] bg-surface/80 px-3 backdrop-blur-xl md:rounded-t-xl">
      <SidebarTrigger className="text-[var(--text-3)] hover:text-foreground" />
      <span className="h-4 w-px bg-ink/10" />
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[13px]">
        <span className="text-[var(--text-4)]">Speakwise</span>
        <ChevronRight className="size-3.5 text-[var(--text-4)]" />
        <h1 className="font-medium text-foreground">{title}</h1>
      </nav>
      <div className="ml-auto flex items-center gap-2">
        {children}
        <ThemeToggle />
      </div>
    </header>
  );
}
