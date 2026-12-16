import { Briefcase, Gauge, GraduationCap, Mic, Users } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = { icon: React.ElementType; from: string; to: string; glow: string };

const tones: Record<string, Tone> = {
  "job-interview": { icon: Briefcase, from: "#8d8bff", to: "#4b48d6", glow: "#7170ff" },
  "client-call": { icon: Users, from: "#5cb8ff", to: "#1f63e0", glow: "#4ea7fc" },
  viva: { icon: GraduationCap, from: "#d39bff", to: "#8436d9", glow: "#c084fc" },
  placement: { icon: Gauge, from: "#4fe0c4", to: "#0b8f86", glow: "#2dd4bf" },
};
const fallback: Tone = { icon: Mic, from: "#9aa0ab", to: "#4b5059", glow: "#8a8f98" };

export const scenarioTone = (id: string) => tones[id] ?? fallback;

export function ScenarioIcon({ id, className }: { id: string; className?: string }) {
  const { icon: Icon, from, to, glow } = scenarioTone(id);
  return (
    <span
      className={cn("icon-tile relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[10px] text-white", className)}
      style={{
        background: `linear-gradient(160deg, ${from}, ${to})`,
        boxShadow: `inset 0 1px 0 #ffffff66, inset 0 -2px 4px #00000033, 0 0 0 1px #ffffff14, 0 6px 18px -6px ${glow}`,
      }}
    >
      <Icon className="relative size-4 drop-shadow-[0_1px_1px_#0006]" strokeWidth={2.2} />
    </span>
  );
}
