import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { api, type MentorProgress, type Problem } from "@/lib/api";
import { LoadError } from "@/components/app/load-error";
import { MentorWorkspace } from "./mentor-workspace";

export const metadata: Metadata = { title: "Code mentor" };

export default async function MentorPage() {
  const { getToken } = await auth.protect();
  const token = await getToken();
  const data = await Promise.all([
    api<{ problems: Problem[] }>("/api/mentor/problems", { token }),
    // Progress is a nice extra; the workspace still works without it.
    api<{ progress: MentorProgress }>("/api/mentor/progress", { token }).then((r) => r.progress, () => null),
  ]).catch(() => null);
  if (!data) {
    return <main id="main" tabIndex={-1} className="mx-auto flex min-h-screen w-full max-w-[1120px] flex-col justify-center p-4"><LoadError message="We can’t load the code mentor right now." /></main>;
  }
  return <MentorWorkspace problems={data[0].problems} initialProgress={data[1]} />;
}
