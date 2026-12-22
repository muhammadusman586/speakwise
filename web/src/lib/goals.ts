import type { Profile } from "./api";

export const goals = [
  { id: "job-interview", label: "Job interview" },
  { id: "viva", label: "Viva" },
  { id: "client-call", label: "Client call" },
] as const;

export type Goal = (typeof goals)[number]["id"];

export function needsGoalPicker(profile: Profile | null): profile is Profile & { firstSpokenAt: null } {
  return profile?.firstSpokenAt === null;
}
