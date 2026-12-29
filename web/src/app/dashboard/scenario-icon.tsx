import { Briefcase, Code2, Flame, Gauge, GraduationCap, Mic, Plane, Users } from "lucide-react";
import { cn } from "@/lib/utils";

/** light = icon colour on white, dark = icon colour on near-black. Muted, not neon. */
type Tone = { icon: React.ElementType; light: string; dark: string };

const tones: Record<string, Tone> = {
  "job-interview": { icon: Briefcase, light: "#ea580c", dark: "#fb923c" },
  "tech-interview": { icon: Code2, light: "#4d7c0f", dark: "#a3e635" },
  "client-call": { icon: Users, light: "#059669", dark: "#34d399" },
  viva: { icon: GraduationCap, light: "#e11d48", dark: "#fb7185" },
  "visa-interview": { icon: Plane, light: "#0369a1", dark: "#7dd3fc" },
  placement: { icon: Gauge, light: "#a16207", dark: "#facc15" },
  "daily-drill": { icon: Flame, light: "#c2410c", dark: "#fdba74" },
};
const fallback: Tone = { icon: Mic, light: "#5f636b", dark: "#8a8f98" };

export const scenarioTone = (id: string) => tones[id] ?? fallback;

/** Linear-style icon: neutral tile + hairline border, coloured line icon. No tints, gradients or glow. */
export function ScenarioIcon({ id, className }: { id: string; className?: string }) {
  const { icon: Icon, light, dark } = scenarioTone(id);
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-ink/[0.08] bg-ink/[0.04] text-[var(--ic)] shadow-[inset_0_1px_0_rgb(255_255_255/0.04)] dark:text-[var(--ic-d)]",
        className,
      )}
      style={{ "--ic": light, "--ic-d": dark } as React.CSSProperties}
    >
      <Icon className="size-[17px]" strokeWidth={1.75} />
    </span>
  );
}
