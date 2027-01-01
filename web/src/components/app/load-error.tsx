"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function LoadError({ message = "We can’t load your calls right now. They are safe." }: { message?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Card className="items-center gap-3 py-12 text-center">
      <p role="alert">{message}</p>
      <Button
        variant="ghost"
        className="btn-quiet"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? "Loading…" : "Try again"}
      </Button>
    </Card>
  );
}
