"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TIME_ZONE_COOKIE } from "@/lib/time-zone";

let refreshedFor: string | null = null;

export function TimeZoneSync({ shown }: { shown?: string }) {
  const router = useRouter();
  useEffect(() => {
    const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!own) return;
    document.cookie = `${TIME_ZONE_COOKIE}=${own}; path=/; max-age=31536000; samesite=lax`;
    if (!shown || shown === own || refreshedFor === own) return;
    refreshedFor = own;
    router.refresh();
  }, [router, shown]);
  return null;
}
