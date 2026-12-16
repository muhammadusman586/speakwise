import { Briefcase, Gauge, GraduationCap, Mic, Users } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = { icon: React.ElementType; glow: string };

const tones: Record<string, Tone> = {
  "job-interview": { icon: Briefcase, glow: "#7170ff" },
  "client-call": { icon: Users, glow: "#3b9cf5" },
  viva: { icon: GraduationCap, glow: "#b46ef5" },
  placement: { icon: Gauge, glow: "#14b8a6" },
};
const fallback: Tone = { icon: Mic, glow: "#8a8f98" };

export const scenarioTone = (id: string) => tones[id] ?? fallback;

/** Flat, outline-style icon: solid soft tint, thin coloured border, line icon. No gradients or glow. */
export function ScenarioIcon({ id, className }: { id: string; className?: string }) {
  const { icon: Icon, glow } = scenarioTone(id);
  return (
    <span
      className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px]", className)}
      style={{ backgroundColor: `${glow}1f`, boxShadow: `inset 0 0 0 1px ${glow}40`, color: glow }}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} />
    </span>
  );
}
