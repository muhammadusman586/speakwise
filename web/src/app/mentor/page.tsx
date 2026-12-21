import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { api, type MentorProgress, type Problem } from "@/lib/api";
import { MentorWorkspace } from "./mentor-workspace";

export const metadata: Metadata = { title: "Code mentor · Speakwise" };

export default async function MentorPage() {
  const { getToken } = await auth.protect();
  const token = await getToken();
  const [{ problems }, progress] = await Promise.all([
    api<{ problems: Problem[] }>("/api/mentor/problems", { token }),
    // Progress is a nice extra; the workspace still works without it.
    api<{ progress: MentorProgress }>("/api/mentor/progress", { token }).then((r) => r.progress, () => null),
  ]);
  return <MentorWorkspace problems={problems} initialProgress={progress} />;
}
