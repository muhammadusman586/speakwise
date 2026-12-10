"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, type EnglishLevel, type ExplainLanguage, type Profile } from "@/lib/api";
import { EXPLAIN_OPTIONS, LEVELS, PLACEMENT_ID } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { StartButton } from "../start-button";

function Option({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "relative flex w-full flex-col gap-1 rounded-xl border p-4 text-left transition-colors hover:bg-muted/50",
        selected && "border-primary bg-primary/5 ring-1 ring-primary",
      )}
    >
      {selected && <Check className="absolute top-3 right-3 size-4 text-primary" />}
      {children}
    </button>
  );
}

export function SettingsForm({ profile }: { profile: Profile }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [level, setLevel] = useState(profile.englishLevel);
  const [explainIn, setExplainIn] = useState(profile.explainIn);
  const [status, setStatus] = useState<string | null>(null);

  async function save(patch: { englishLevel?: EnglishLevel; explainIn?: ExplainLanguage }) {
    setStatus("Saving…");
    try {
      await api("/api/me/profile", { method: "PATCH", token: await getToken(), body: patch });
      setStatus("Saved. Your next call uses this.");
      router.refresh();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Could not save");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Your English level</CardTitle>
          <CardDescription>
            {!profile.englishLevel
              ? "Not set yet. Take the level check, or pick the level that sounds most like you."
              : profile.levelSource === "self"
                ? "You chose this level, so it stays until you change it or retake the level check."
                : "Your calls set this and it updates as you improve. Pick one yourself if it feels wrong."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div role="radiogroup" aria-label="English level" className="grid gap-2">
            {LEVELS.map((l) => (
              <Option
                key={l.id}
                selected={level === l.id}
                onClick={() => {
                  setLevel(l.id);
                  void save({ englishLevel: l.id });
                }}
              >
                <span className="flex items-center gap-2 font-medium">
                  <Badge variant={level === l.id ? "default" : "secondary"}>{l.id}</Badge> {l.name}
                </span>
                <span className="text-sm text-muted-foreground">{l.canDo}</span>
                <span className="text-xs text-muted-foreground">Coach: {l.coach}</span>
              </Option>
            ))}
          </div>
          <StartButton
            scenarioId={PLACEMENT_ID}
            label={profile.englishLevel ? "Retake the 4-minute level check" : "Take the 4-minute level check"}
            size="default"
            variant="outline"
          />
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Explain my mistakes in</CardTitle>
          <CardDescription>
            Grammar tips, the coach&apos;s summary and &ldquo;I&apos;m stuck&rdquo; hints use this language. Corrected sentences always stay in English.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div role="radiogroup" aria-label="Explanation language" className="grid gap-2">
            {EXPLAIN_OPTIONS.map((o) => (
              <Option
                key={o.id}
                selected={explainIn === o.id}
                onClick={() => {
                  setExplainIn(o.id);
                  void save({ explainIn: o.id });
                }}
              >
                <span className="font-medium">{o.label}</span>
                <span dir="auto" className="block text-start text-sm text-muted-foreground">{o.sample}</span>
              </Option>
            ))}
          </div>
        </CardContent>
      </Card>

      {status && (
        <p role="status" className="text-sm text-muted-foreground lg:col-span-2">
          {status}
        </p>
      )}
    </div>
  );
}
