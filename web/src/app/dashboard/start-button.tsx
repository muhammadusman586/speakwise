"use client";

import { startTransition, useOptimistic, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";

export function useStartPractice() {
  const { getToken } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useOptimistic<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function start(scenarioId: string, saveGoal = false) {
    startTransition(async () => {
      setBusy(scenarioId);
      setError(null);
      try {
        const token = await getToken();
        if (saveGoal) {
          await api("/api/me/profile", { method: "PATCH", token, body: { goal: scenarioId } });
        }
        const { session } = await api<{ session: { id: string } }>("/api/sessions", {
          method: "POST",
          token,
          body: { scenarioId },
        });
        router.push(`/practice/${session.id}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not start the session");
      }
    });
  }

  return { start, busy, error };
}

export function StartButton({
  scenarioId,
  label = "Start practice",
  size = "lg",
  variant = "default",
  className,
}: {
  scenarioId: string;
  label?: string;
  size?: "sm" | "default" | "lg";
  variant?: "default" | "outline" | "secondary";
  className?: string;
}) {
  const { start, busy, error } = useStartPractice();

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Button size={size} variant={variant === "default" ? "default" : "ghost"} className={cn("w-full", variant === "default" ? "btn-brand" : "btn-quiet")} onClick={() => start(scenarioId)} disabled={busy !== null}>
        <Mic data-icon="inline-start" /> {busy ? "Starting…" : label}
      </Button>
      {error && <p role="alert" className="text-[13px] text-destructive">{error}</p>}
    </div>
  );
}
