"use client";

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { clearMentorStorage } from "@/lib/mentor-storage";

export function ClearOnSignOut() {
  const { isLoaded, userId } = useAuth();
  useEffect(() => {
    if (isLoaded && !userId) clearMentorStorage();
  }, [isLoaded, userId]);
  return null;
}
