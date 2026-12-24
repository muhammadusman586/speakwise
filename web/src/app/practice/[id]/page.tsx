import { notFound, redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { goals, needsGoalPicker } from "@/lib/goals";
import { LoadError } from "@/components/app/load-error";
import { api, isNotFound, type Profile, type PracticeSession, type Scenario } from "@/lib/api";
import { PracticeCall, type CodingSetup } from "./practice-call";
import type { CodeSnapshot, Problem } from "@/lib/api";

export const metadata = { title: "Practice call" };

export default async function PracticePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { getToken } = await auth.protect();
  const token = await getToken();

  let session: PracticeSession;
  let scenarios: Scenario[];
  try {
    [{ session }, { scenarios }] = await Promise.all([
      api<{ session: PracticeSession }>(`/api/sessions/${id}`, { token }),
      api<{ scenarios: Scenario[] }>("/api/scenarios"),
    ]);
  } catch (e) {
    if (isNotFound(e)) notFound();
    return <main id="main" tabIndex={-1} className="mx-auto flex min-h-screen w-full max-w-[1120px] flex-col justify-center p-4"><LoadError /></main>;
  }
  if (session.status === "completed" || session.status === "ending") redirect(`/sessions/${id}`);

  const scenario = scenarios.find((s) => s.id === session.scenarioId);
  if (!scenario) notFound();

  let goalLabel: string | undefined;
  let firstCall = false;
  if (session.status === "created") {
    const goal = goals.find((g) => g.id === scenario.id);
    const profile = await api<{ profile: Profile }>("/api/me/profile", { token }).then((r) => r.profile, () => null);
    firstCall = !!profile && !profile.firstSpokenAt;
    if (goal && needsGoalPicker(profile) && profile.goal === goal.id) goalLabel = goal.label;
  }

  let coding: CodingSetup | undefined;
  if (session.problemId) {
    const { problem, code } = await api<{ problem: Problem; code: CodeSnapshot | null }>(`/api/sessions/${id}/problem`, { token });
    coding = { problem, saved: code };
  }

  return <PracticeCall goalLabel={goalLabel} firstCall={firstCall} key={session.id} resume={session.status === "in_progress"} sessionId={session.id} scenario={scenario} targetRole={session.targetRole} focus={session.focus ?? null} coding={coding} />;
}
