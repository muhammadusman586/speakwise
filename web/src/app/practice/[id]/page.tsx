import { notFound, redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { api, type PracticeSession, type Scenario } from "@/lib/api";
import { PracticeCall, type CodingSetup } from "./practice-call";
import type { CodeSnapshot, Problem } from "@/lib/api";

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
  } catch {
    notFound();
  }
  if (session.status === "completed" || session.status === "ending") redirect(`/sessions/${id}`);

  const scenario = scenarios.find((s) => s.id === session.scenarioId);
  if (!scenario) notFound();

  let coding: CodingSetup | undefined;
  if (session.problemId) {
    const { problem, code } = await api<{ problem: Problem; code: CodeSnapshot | null }>(`/api/sessions/${id}/problem`, { token });
    coding = { problem, saved: code };
  }

  return <PracticeCall key={session.id} resume={session.status === "in_progress"} sessionId={session.id} scenario={scenario} targetRole={session.targetRole} focus={session.focus ?? null} coding={coding} />;
}
