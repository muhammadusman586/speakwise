import { VoiceOrb } from "@/components/app/voice-orb";

export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6" aria-busy="true">
      <VoiceOrb size={96} />
      <p className="text-[13px] text-[var(--text-3)]">Preparing your practice room…</p>
    </div>
  );
}
