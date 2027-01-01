import { ChevronRight } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b border-[var(--line)] bg-background px-3 font-sans md:px-6">
      <SidebarTrigger className="text-[var(--text-3)] hover:text-foreground md:-ml-2" />
      <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
        <span className="hidden text-[var(--text-3)] sm:inline">Speakwise</span>
        <ChevronRight className="hidden size-3.5 text-[var(--text-3)] sm:block" strokeWidth={1.5} />
        <h1 className="truncate font-sans font-medium text-foreground">{title}</h1>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2 md:gap-4">
        <ThemeToggle />
        {children}
      </div>
    </header>
  );
}

export function PageTitle({
  title,
  description,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h2 className="text-[18px] leading-6 font-semibold tracking-[-0.3px]">{title}</h2>
        {description && <p className="mt-0.5 max-w-2xl text-[14px] leading-5 text-[var(--text-2)]">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function SectionTitle({
  title,
  description,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[68px] flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y border-[var(--line)] py-3">
      <div className="min-w-0">
        <h3 className="text-[17px] leading-6 font-medium">{title}</h3>
        {description && <div className="text-[14px] text-[var(--text-2)]">{description}</div>}
      </div>
      {children}
    </div>
  );
}
