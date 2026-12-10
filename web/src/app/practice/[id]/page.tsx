import { notFound, redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { api, type PracticeSession, type Scenario } from "@/lib/api";
import { PracticeCall } from "./practice-call";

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
  if (session.status === "completed") redirect(`/sessions/${id}`);

  const scenario = scenarios.find((s) => s.id === session.scenarioId);
  if (!scenario) notFound();

  return <PracticeCall sessionId={session.id} scenario={scenario} targetRole={session.targetRole} />;
}
