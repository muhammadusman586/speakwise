import { cn } from "@/lib/utils";

export function VoiceOrb({ size = 120, rings = true, className }: { size?: number; rings?: boolean; className?: string }) {
  return (
    <div className={cn("relative flex items-center justify-center", className)} style={{ width: size * 1.25, height: size * 1.25 }}>
      {rings && (
        <>
          <span className="animate-pulse-ring absolute rounded-full border border-[#7170ff]/40" style={{ inset: size * 0.125 }} />
          <span className="animate-pulse-ring absolute rounded-full border border-[#4ea7fc]/30 [animation-delay:0.9s]" style={{ inset: size * 0.125 }} />
        </>
      )}
      <div className={cn("orb animate-breathe", size < 40 && "orb-sm")} style={{ width: size, height: size }}>
        <span className="grain" />
      </div>
    </div>
  );
}

export function ScoreRing({ value, size = 148, label }: { value: number | null; size?: number; label?: string }) {
  const r = (size - 14) / 2;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4ea7fc" />
            <stop offset="100%" stopColor="#a8a7ff" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={7} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ring-grad)"
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          style={{ filter: "drop-shadow(0 0 8px #7170ff88)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[40px] leading-none font-semibold tracking-[-0.04em] tabular-nums">{value ?? "—"}</span>
        {label && <span className="mt-1.5 text-[11.5px] text-[var(--text-3)]">{label}</span>}
      </div>
    </div>
  );
}
