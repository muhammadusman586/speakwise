import "server-only";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { api, type PracticeSession, type Scenario } from "@/lib/api";

/** Loads scenarios and the user's sessions once per request (shared by the layout and the pages). */
export const loadDashboardData = cache(async () => {
  const { getToken } = await auth.protect();
  const token = await getToken();
  try {
    const [{ scenarios }, { sessions }] = await Promise.all([
      api<{ scenarios: Scenario[] }>("/api/scenarios"),
      api<{ sessions: PracticeSession[] }>("/api/sessions", { token }),
    ]);
    return { scenarios, sessions, error: null as string | null };
  } catch (e) {
    return {
      scenarios: [] as Scenario[],
      sessions: [] as PracticeSession[],
      error: e instanceof Error ? e.message : "The API is not reachable",
    };
  }
});
