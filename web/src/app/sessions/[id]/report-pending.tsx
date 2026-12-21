"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api, type PracticeSession } from "@/lib/api";
import { cn } from "@/lib/utils";
import { VoiceOrb } from "@/components/app/voice-orb";

/** The agent builds the report when the call ends. Poll until it's ready, then finish it ourselves as a fallback. */
export function ReportPending({ sessionId }: { sessionId: string }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const started = Date.now();

    async function tick() {
      if (cancelled) return;
      try {
        const token = await getToken();
        const { session } = await api<{ session: PracticeSession }>(`/api/sessions/${sessionId}`, { token });
        if (session.status === "completed") return router.refresh();
        // A direct visit to the report must never finish a live or reconnecting call.
        if (session.status !== "ending") return router.replace(`/practice/${sessionId}`);
        if (Date.now() - started > 15_000) {
          await api(`/api/sessions/${sessionId}/complete`, { method: "POST", token });
          return router.refresh();
        }
      } catch (e) {
        if (Date.now() - started > 15_000) {
          return setFailed(e instanceof Error ? e.message : "Could not build the report");
        }
      }
      setTimeout(tick, 2000);
    }
    const t = setTimeout(tick, 1500);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [getToken, router, sessionId]);

  return (
    <Card className="panel-glow mt-8">
      <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
        {failed ? (
          <>
            <p className="font-medium">We couldn&apos;t build a report for this call.</p>
            <p className="max-w-md text-sm text-muted-foreground">{failed}</p>
            <Link href="/dashboard" className={cn(buttonVariants(), "btn-brand")}>Back to dashboard</Link>
          </>
        ) : (
          <>
            <VoiceOrb size={88} />
            <p className="mt-2 text-[16px] font-semibold">Analysing your speech…</p>
            <p className="text-[13px] text-[var(--text-3)]">Pace, fillers, pauses and confidence. This takes a few seconds.</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
