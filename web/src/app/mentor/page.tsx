import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { api, type Problem } from "@/lib/api";
import { MentorWorkspace } from "./mentor-workspace";

export const metadata: Metadata = { title: "Code mentor · Speakwise" };

export default async function MentorPage() {
  const { getToken } = await auth.protect();
  const { problems } = await api<{ problems: Problem[] }>("/api/mentor/problems", { token: await getToken() });
  return <MentorWorkspace problems={problems} />;
}
