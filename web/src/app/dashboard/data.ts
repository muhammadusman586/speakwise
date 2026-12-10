import "server-only";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { api, type PracticeSession, type Profile, type Scenario } from "@/lib/api";

/** Loads scenarios and the user's sessions once per request (shared by the layout and the pages). */
export const loadDashboardData = cache(async () => {
  const { getToken } = await auth.protect();
  const token = await getToken();
  try {
    const [{ scenarios: all }, { sessions }, { profile }] = await Promise.all([
      api<{ scenarios: Scenario[] }>("/api/scenarios"),
      api<{ sessions: PracticeSession[] }>("/api/sessions", { token }),
      api<{ profile: Profile }>("/api/me/profile", { token }),
    ]);
    return {
      /** Practice scenarios only (the level check is separate). */
      scenarios: all.filter((s) => s.kind !== "placement"),
      allScenarios: all,
      sessions,
      profile: profile as Profile | null,
      error: null as string | null,
    };
  } catch (e) {
    return {
      scenarios: [] as Scenario[],
      allScenarios: [] as Scenario[],
      sessions: [] as PracticeSession[],
      profile: null as Profile | null,
      error: e instanceof Error ? e.message : "The API is not reachable",
    };
  }
});
