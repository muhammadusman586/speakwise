import { cn } from "@/lib/utils";

const tones = {
  purple: "text-[var(--tone-purple)]",
  orange: "text-[var(--tone-orange)]",
  green: "text-[var(--tone-green)]",
};

export function StatCard({
  icon: Icon,
  tone,
  label,
  aside,
  value,
  unit,
  foot,
  note,
  children,
}: {
  icon: React.ElementType;
  tone: keyof typeof tones;
  label: string;
  aside?: React.ReactNode;
  value: React.ReactNode;
  unit?: string;
  foot: React.ReactNode;
  note?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[182px] flex-col rounded-2xl border border-[var(--line)] bg-card p-4 sm:p-5">
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="flex items-center gap-1.5 text-[14px] text-[var(--text-2)]">
          <Icon className={cn("icon", tones[tone])} /> {label}
        </p>
        {aside}
      </div>
      <p className="mt-3 text-[38px] leading-[1.1] font-semibold tracking-[-1.2px] tabular-nums">
        {value}
        {unit && <span className="ml-1.5 text-[14px] font-normal tracking-normal text-[var(--text-3)]">{unit}</span>}
      </p>
      <div className="mt-1 text-[14px] text-balance text-[var(--text-2)]">{foot}</div>
      {children && (
        <div className="mt-auto pt-4">
          {note && <p className="mb-2 text-[13px] text-[var(--text-3)]">{note}</p>}
          {children}
        </div>
      )}
    </div>
  );
}
