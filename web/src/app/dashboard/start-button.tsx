"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api";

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
  const { getToken } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const { session } = await api<{ session: { id: string } }>("/api/sessions", {
        method: "POST",
        token: await getToken(),
        body: { scenarioId },
      });
      router.push(`/practice/${session.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the session");
      setBusy(false);
    }
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Button size={size} variant={variant === "default" ? "default" : "ghost"} className={cn("w-full", variant === "default" ? "btn-brand" : "btn-quiet")} onClick={start} disabled={busy}>
        <Mic data-icon="inline-start" /> {busy ? "Starting…" : label}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
