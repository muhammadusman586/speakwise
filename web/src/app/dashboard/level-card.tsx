import Link from "next/link";
import { Gauge, Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Profile } from "@/lib/api";
import { PLACEMENT_ID, levelInfo } from "@/lib/levels";
import { StartButton } from "./start-button";

const sourceLabel = { placement: "From your level check", call: "Updated after your last call", self: "Set by you" } as const;

/** Shows the learner's English level, or invites them to take the level check. */
export function LevelCard({ profile }: { profile: Profile | null }) {
  if (!profile) return null;
  if (!profile.englishLevel) {
    return (
      <Card className="bg-primary/5 ring-primary/20" data-name="level">
        <CardHeader>
          <CardDescription className="flex items-center gap-2 text-primary">
            <Gauge className="size-4" /> Find your level
          </CardDescription>
          <CardTitle>Take a 4-minute level check first</CardTitle>
          <CardDescription>
            A short, relaxed chat estimates your spoken English level (A2 to C1). Then the coach speaks at your level: slower and
            simpler if you are starting out, more challenging if you are advanced.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <StartButton scenarioId={PLACEMENT_ID} label="Start level check" size="default" />
          <Link href="/dashboard/settings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            or choose your level yourself
          </Link>
        </CardContent>
      </Card>
    );
  }
  const info = levelInfo(profile.englishLevel);
  return (
    <Card data-name="level">
      <CardHeader>
        <CardDescription className="flex items-center gap-2">
          <Gauge className="size-4" /> Your English level
        </CardDescription>
        <CardTitle className="flex items-center gap-2 text-xl">
          <Badge className="text-sm">{info.id}</Badge> {info.name}
        </CardTitle>
        <CardAction>
          <Link href="/dashboard/settings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <Settings2 data-icon="inline-start" /> Change
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm">
        <p>{info.canDo}</p>
        <p className="text-muted-foreground">Your coach: {info.coach}</p>
        {profile.levelSource && <p className="mt-1 text-xs text-muted-foreground">{sourceLabel[profile.levelSource]}</p>}
      </CardContent>
    </Card>
  );
}
