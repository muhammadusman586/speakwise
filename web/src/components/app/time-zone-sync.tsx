"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TIME_ZONE_COOKIE } from "@/lib/time-zone";

let refreshedFor: string | null = null;
let cleared = false;

export function clearTimeZone() {
  cleared = true;
  document.cookie = `${TIME_ZONE_COOKIE}=; path=/; max-age=0`;
}

export function TimeZoneSync({ shown }: { shown?: string }) {
  const router = useRouter();
  useEffect(() => {
    const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!own || cleared) return;
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${TIME_ZONE_COOKIE}=${own}; path=/; max-age=31536000; samesite=lax${secure}`;
    if (!shown || shown === own || refreshedFor === own) return;
    refreshedFor = own;
    router.refresh();
  }, [router, shown]);
  return null;
}
