import "server-only";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { api, type MentorProgress, type PracticeSession, type Profile, type Scenario } from "@/lib/api";

export const loadDashboardData = cache(async () => {
  const { getToken } = await auth.protect();
  const token = await getToken();
  try {
    const [{ scenarios: all }, { sessions }, { profile }, mentor] = await Promise.all([
      api<{ scenarios: Scenario[] }>("/api/scenarios"),
      api<{ sessions: PracticeSession[] }>("/api/sessions", { token }),
      api<{ profile: Profile }>("/api/me/profile", { token }),
      api<{ progress: MentorProgress }>("/api/mentor/progress", { token }).then((r) => r.progress, () => null),
    ]);
    return {
      scenarios: all.filter((s) => s.kind !== "placement"),
      allScenarios: all,
      sessions,
      profile: profile as Profile | null,
      mentor,
      error: null as string | null,
    };
  } catch (e) {
    return {
      scenarios: [] as Scenario[],
      allScenarios: [] as Scenario[],
      sessions: [] as PracticeSession[],
      profile: null as Profile | null,
      mentor: null as MentorProgress | null,
      error: e instanceof Error ? e.message : "The API is not reachable",
    };
  }
});
