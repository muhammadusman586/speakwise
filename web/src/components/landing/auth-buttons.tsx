"use client";

import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AuthButtons({ stacked = false }: { stacked?: boolean }) {
  const primary = cn(buttonVariants({ size: "lg" }), "btn-brand h-8 px-3.5 text-[13px]");
  return (
    <>
      <Show when="signed-out">
        <Link href="/sign-in" className={cn(buttonVariants({ variant: stacked ? "outline" : "ghost", size: "lg" }), "h-8 text-[13px] font-medium text-[var(--text-3)] hover:text-foreground")}>Sign in</Link>
        <Link href="/sign-up" className={primary}>Start practising</Link>
      </Show>
      <Show when="signed-in">
        <Link href="/dashboard" className={primary}>Go to dashboard</Link>
        {!stacked && <UserButton />}
      </Show>
    </>
  );
}
