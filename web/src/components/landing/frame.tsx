import { cn } from "@/lib/utils";

export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-[1200px] px-6", className)}>{children}</div>;
}

export function PageFrame({ children }: { children: React.ReactNode }) {
  return <div className="relative flex flex-1 flex-col overflow-x-clip">{children}</div>;
}

export function Divider() {
  return <div aria-hidden className="mx-auto h-px w-full max-w-[1200px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />;
}

export function DotMark({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block size-1.5 rounded-full bg-[var(--brand)] shadow-[0_0_8px_var(--brand)]", className)} />;
}

export function Kicker({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("flex items-center gap-2 text-[13px] font-medium text-[var(--text-3)]", className)}>
      <DotMark />
      {children}
    </p>
  );
}
