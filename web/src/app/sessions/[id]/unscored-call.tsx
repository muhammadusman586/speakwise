"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { StartButton } from "@/app/dashboard/start-button";
import { Card } from "@/components/ui/card";

export function UnscoredCall({ scenarioId, createdAt }: { scenarioId: string; createdAt: string }) {
  const router = useRouter();
  useEffect(() => {
    // A just-ended call may still be flushing the learner's final turn.
    if (Date.now() - Date.parse(createdAt) > 4 * 3600_000) return;
    const timer = setTimeout(() => router.refresh(), 4000);
    return () => clearTimeout(timer);
  }, [createdAt, router]);

  return (
    <Card className="mt-8 items-center gap-4 px-6 py-12 text-center">
      <p className="font-medium">No speech recorded. This call wasn&apos;t scored.</p>
      <StartButton scenarioId={scenarioId} label="Start a new call" size="default" />
    </Card>
  );
}
