"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { AudioLines, Check, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { api, type EnglishLevel, type ExplainLanguage, type LevelPoint, type Profile } from "@/lib/api";
import { EXPLAIN_OPTIONS, LEVELS, PLACEMENT_ID } from "@/lib/levels";
import { moveRadio } from "@/lib/radio-keys";
import { cn } from "@/lib/utils";
import { StartButton } from "../start-button";

const glyph: Record<ExplainLanguage, string> = { en: "En", "roman-ur": "Ur", ur: "اُ" };

function Signal({ step, active }: { step: number; active: boolean }) {
  return (
    <span className="flex h-4 items-end gap-[3px]" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn(
            "w-[3px] rounded-full",
            i <= step ? (active ? "bg-[var(--tone-purple)]" : "bg-[var(--text-3)]") : "bg-[var(--track)]",
          )}
          style={{ height: `${(i + 1) * 25}%` }}
        />
      ))}
    </span>
  );
}

function Option({
  selected,
  tabbable,
  onClick,
  children,
  className,
}: {
  selected: boolean;
  tabbable: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      tabIndex={tabbable ? 0 : -1}
      onClick={onClick}
      className={cn(
        "relative flex w-full gap-3 rounded-[10px] border border-[var(--line)] bg-card p-4 text-left transition-colors hover:border-[var(--line-deep)]",
        selected && "border-[var(--tone-purple)] hover:border-[var(--tone-purple)]",
        className,
      )}
    >
      {selected && (
        <span className="absolute top-3 right-3 flex size-[18px] items-center justify-center rounded-full bg-primary">
          <Check className="size-3 text-white" strokeWidth={3} />
        </span>
      )}
      {children}
    </button>
  );
}

export function SettingsForm({ profile, levels }: { profile: Profile; levels: LevelPoint[] }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [level, setLevel] = useState(profile.englishLevel);
  const [explainIn, setExplainIn] = useState(profile.explainIn);
  const [status, setStatus] = useState<{ text: string; busy: boolean; failed?: boolean } | null>(null);

  async function save(patch: { englishLevel?: EnglishLevel; explainIn?: ExplainLanguage }) {
    setStatus({ text: "Saving…", busy: true });
    try {
      await api("/api/me/profile", { method: "PATCH", token: await getToken(), body: patch });
      setStatus({ text: "Saved. Your next call uses this.", busy: false });
      router.refresh();
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : "Could not save", busy: false, failed: true });
    }
  }

  const idx = LEVELS.findIndex((l) => l.id === level);
  const current = idx >= 0 ? LEVELS[idx] : null;

  return (
    <div className="flex flex-col gap-6">
      <Card className="gap-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[14px] text-[var(--text-2)]">
              <AudioLines className="icon text-[var(--tone-purple)]" /> Your coach is set to
            </p>
            <h3 className="mt-3 text-[38px] leading-[1.1] font-semibold tracking-[-1.2px]">
              {current ? (
                <>
                  {current.id}{" "}
                  <span className="text-[14px] font-normal tracking-normal text-[var(--text-3)]">{current.name}</span>
                </>
              ) : (
                <span className="text-[24px] tracking-[-0.5px]">No level yet</span>
              )}
            </h3>
            <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[var(--text-2)]">
              {current
                ? `Your coach ${current.coach.charAt(0).toLowerCase()}${current.coach.slice(1)}`
                : "Take the level check, or pick the level that sounds most like you below."}
            </p>
            <p className="mt-1 text-[13px] text-[var(--text-3)]">
              {!profile.englishLevel
                ? "Not set yet."
                : profile.levelSource === "self"
                  ? "You chose this level. It stays until you change it or retake the level check."
                  : "Set by your calls. It changes when two longer calls in a row agree."}
            </p>
          </div>
          <StartButton
            scenarioId={PLACEMENT_ID}
            label={profile.englishLevel ? "Retake level check" : "Take level check"}
            size="default"
            className="w-full sm:w-auto"
          />
        </div>
        <div>
          <div className="grid grid-cols-4 gap-1">
            {LEVELS.map((l, i) => (
              <div key={l.id}>
                <div
                  className={cn("h-[15px] rounded-[3px]", i <= idx ? "bg-[var(--tone-purple)]" : "bg-[var(--track)]")}
                />
                <p
                  className={cn("mt-2 text-[13px]", i === idx ? "font-medium text-foreground" : "text-[var(--text-4)]")}
                >
                  {l.id} <span className="hidden sm:inline">· {l.name}</span>
                </p>
              </div>
            ))}
          </div>
          {levels.length > 1 && (
            <ol
              aria-label="Your level over time"
              className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[var(--text-3)]"
            >
              {levels.slice(-4).map((p) => (
                <li key={p.at}>
                  <span className="font-medium text-foreground">{p.level}</span>{" "}
                  {new Date(p.at).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    timeZone: "Asia/Karachi",
                  })}
                </li>
              ))}
            </ol>
          )}
        </div>
      </Card>

      <div className="grid items-start gap-3 lg:grid-cols-[1.35fr_1fr]">
        <Card className="gap-4 p-4 sm:p-5">
          <div>
            <h3 className="text-[15px] font-medium">Change your level</h3>
            <p className="mt-1 text-[13px] text-[var(--text-3)]">
              The coach changes its speed, words and follow-ups to match.
            </p>
          </div>
          <div role="radiogroup" aria-label="English level" onKeyDown={moveRadio} className="grid gap-2 sm:grid-cols-2">
            {LEVELS.map((l, i) => (
              <Option
                key={l.id}
                selected={level === l.id}
                tabbable={level ? level === l.id : i === 0}
                className="flex-col gap-2"
                onClick={() => {
                  setLevel(l.id);
                  void save({ englishLevel: l.id });
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Signal step={i} active={level === l.id} />
                  <span className="text-[14px] font-semibold">{l.id}</span>
                  <span className="text-[13px] text-[var(--text-3)]">{l.name}</span>
                </span>
                <span className="text-[13px] leading-relaxed text-[var(--text-2)]">{l.canDo}</span>
              </Option>
            ))}
          </div>
        </Card>

        <Card className="h-fit gap-4 p-4 sm:p-5">
          <div>
            <h3 className="text-[15px] font-medium">Explain my mistakes in</h3>
            <p className="mt-1 text-[13px] text-[var(--text-3)]">
              Used for grammar tips, the coach&apos;s summary and &ldquo;I&apos;m stuck&rdquo; hints. Corrected
              sentences stay in English.
            </p>
          </div>
          <div role="radiogroup" aria-label="Explanation language" onKeyDown={moveRadio} className="grid gap-2">
            {EXPLAIN_OPTIONS.map((o) => (
              <Option
                key={o.id}
                selected={explainIn === o.id}
                tabbable={explainIn === o.id}
                className="items-center"
                onClick={() => {
                  setExplainIn(o.id);
                  void save({ explainIn: o.id });
                }}
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg text-[13px] font-medium",
                    explainIn === o.id
                      ? "bg-[var(--track-bg)] text-[var(--track-text)]"
                      : "bg-[var(--field)] text-[var(--text-2)]",
                  )}
                >
                  {glyph[o.id]}
                </span>
                <span className="min-w-0 pr-6">
                  <span className="block text-[13.5px] font-medium">{o.label}</span>
                  <span dir="auto" className="mt-0.5 block text-start text-[13px] text-[var(--text-3)]">
                    {o.sample}
                  </span>
                </span>
              </Option>
            ))}
          </div>
        </Card>
      </div>

      <div role="status" className="contents">
        {status && (
          <p
            className={cn(
              "flex items-center gap-2 text-[13px]",
              status.failed ? "text-danger-text" : "text-[var(--text-3)]",
            )}
          >
            {status.busy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              !status.failed && <Check className="size-3.5 text-emerald-700 dark:text-emerald-400" />
            )}{" "}
            {status.text}
          </p>
        )}
      </div>
    </div>
  );
}
