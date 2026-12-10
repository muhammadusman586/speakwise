"use client";

import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AuthButtons({ stacked = false }: { stacked?: boolean }) {
  return (
    <>
      <Show when="signed-out">
        <Link href="/sign-in" className={buttonVariants({ variant: stacked ? "outline" : "ghost", size: "lg" })}>Sign in</Link>
        <Link href="/sign-up" className={cn(buttonVariants({ size: "lg" }), "px-4")}>Start practising free</Link>
      </Show>
      <Show when="signed-in">
        <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }), "px-4")}>Go to dashboard</Link>
        {!stacked && <UserButton />}
      </Show>
    </>
  );
}
