"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, type PracticeSession } from "@/lib/api";

/** Shown while the language coach is still working. Polls until it finishes, then reloads the page data. */
export function LanguagePending({ sessionId, startedAt }: { sessionId: string; startedAt: string }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      if (cancelled) return;
      try {
        const token = await getToken();
        const { session } = await api<{ session: PracticeSession }>(`/api/sessions/${sessionId}`, { token });
        if (session.report?.language?.status !== "pending") return router.refresh();
      } catch {
        /* keep polling */
      }
      if (Date.now() - Date.parse(startedAt) > 3 * 60_000) return setStuck(true);
      timer = setTimeout(tick, 2500);
    }
    timer = setTimeout(tick, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [getToken, router, sessionId, startedAt]);

  if (stuck) return <RetryAnalysis sessionId={sessionId} message="This is taking longer than it should." />;

  return (
    <div className="flex items-center gap-4 rounded-xl border border-primary/30 bg-primary/5 p-5">
      <div className="flex h-8 items-end gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="animate-wave w-1.5 rounded-full bg-primary" style={{ animationDelay: `${i * 0.12}s`, height: "100%" }} />
        ))}
      </div>
      <div>
        <p className="font-medium">Your coach is checking your English…</p>
        <p className="text-sm text-muted-foreground">Grammar fixes, better answers and word upgrades will appear here in about 10 seconds.</p>
      </div>
    </div>
  );
}

export function RetryAnalysis({ sessionId, message }: { sessionId: string; message: string }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function retry() {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/sessions/${sessionId}/analyse`, { method: "POST", token: await getToken() });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the analysis");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed p-5">
      <div>
        <p className="font-medium">{message}</p>
        <p className="text-sm text-muted-foreground">{error ?? "Your speech scores are safe. Run the English check again."}</p>
      </div>
      <Button onClick={retry} disabled={busy}>
        <RotateCcw data-icon="inline-start" /> {busy ? "Starting…" : "Try again"}
      </Button>
    </div>
  );
}
