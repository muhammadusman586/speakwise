"use client";

import { useState } from "react";
import { Check, Mic, Square, Volume2 } from "lucide-react";
import type { ReportFix } from "@/lib/report-fixes";
import { Button } from "@/components/ui/button";
import type { PronunciationItem } from "@/lib/api";
import { compareSpeech, toWords, useListen, useSpeak, type Heard } from "@/hooks/use-speech";
import { AnswerAgain } from "./answer-again";
import { cn } from "@/lib/utils";

type Speak = ReturnType<typeof useSpeak>;
type Listen = ReturnType<typeof useListen>;

function ListenButton({ id, text, speech, rate, label = "Listen" }: { id: string; text: string; speech: Speak; rate?: number; label?: string }) {
  if (!speech.supported) return null;
  const playing = speech.speakingId === id;
  return (
    <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-9" onClick={() => speech.speak(id, text, rate)} aria-pressed={playing}>
      {playing ? <Square data-icon="inline-start" /> : <Volume2 data-icon="inline-start" />}
      {playing ? "Stop" : label}
    </Button>
  );
}

function NoMicNote({ listen }: { listen: Listen }) {
  if (listen.error) return <p role="alert" className="text-[13px] text-destructive">{listen.error}</p>;
  if (!listen.supported) return <p className="text-[13px] text-muted-foreground">Speaking practice works in Chrome, Edge and Safari.</p>;
  return null;
}

export function Fix({ fix, first = false, prompt }: { fix: ReportFix; first?: boolean; prompt?: string | null }) {
  const speech = useSpeak();
  const listen = useListen();
  const id = "repeat";
  const [expanded, setExpanded] = useState(false);
  const long = first && (fix.original.length > 110 || fix.corrected.length > 130 || fix.reason.length > 120);
  const compact = long && !expanded;
  const [attempt, setAttempt] = useState<ReturnType<typeof compareSpeech> | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const listening = listen.listeningId === id;

  async function practise() {
    if (listening) return listen.stop();
    const heard = await listen.listen(id, { continuous: true });
    if (!heard) return;
    const result = compareSpeech(fix.corrected, heard.alternatives[0]!);
    setAttempt(result);
    setBest((b) => Math.max(b ?? 0, result.score));
  }

  return (
    <div className="space-y-3 wrap-anywhere">
      {fix.question && !first && <p className="font-medium">{fix.question}</p>}
      <div>
        <p className="text-[13px] font-medium text-[var(--text-3)]">You said</p>
        <p className={cn("mt-1 text-[var(--text-2)]", first && "text-base", compact && "line-clamp-3")}>{fix.original}</p>
      </div>
      <div>
        <p className="text-[13px] font-medium text-brand-text">Say this</p>
        <p className={cn("mt-1 font-medium", compact && "line-clamp-5", first ? "text-[22px] leading-snug tracking-tight" : "text-base")}>
          {attempt
            ? attempt.words.map((w, i) => (
                <span key={i} className={cn(!w.said && "rounded bg-amber-500/20 text-amber-700 dark:text-amber-300")}>
                  {w.word}{" "}
                </span>
              ))
            : fix.corrected}
        </p>
      </div>
      <p dir="auto" className={cn("text-sm text-[var(--text-2)]", compact && "line-clamp-3")}>{fix.reason}</p>
      {long && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="text-sm font-medium text-brand-text">
          {expanded ? "Show less" : "Show full fix"}
        </button>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {prompt && <AnswerAgain question={prompt} />}
        <ListenButton id="hear" text={fix.corrected} speech={speech} label="Hear it" />
        {fix.kind === "answer" && !prompt && listen.supported && (
          <Button type="button" size="sm" variant={listening ? "destructive" : "default"} onClick={practise}>
            {listening ? <Square data-icon="inline-start" /> : <Mic data-icon="inline-start" />}
            {listening ? "Done" : "Say it"}
          </Button>
        )}
        <span role="status" className="contents">{attempt && (
          <span className="text-sm">
            <strong className={cn(attempt.score >= 85 ? "text-emerald-700 dark:text-emerald-400" : attempt.score >= 60 ? "text-amber-700 dark:text-amber-300" : "text-destructive")}>
              {attempt.score}% match
            </strong>
            {best !== null && best > attempt.score && <span className="text-muted-foreground"> · best {best}%</span>}
            {attempt.score < 100 && <span className="text-muted-foreground"> · highlighted words were missed</span>}
          </span>
        )}</span>
      </div>
      {fix.kind === "answer" && listen.error && <NoMicNote listen={listen} />}
    </div>
  );
}

export function Pronunciation({ items }: { items: PronunciationItem[] }) {
  const speech = useSpeak();
  const listen = useListen();
  if (!items.length) {
    return <Empty>The coach heard every word clearly. Nothing to practise here.</Empty>;
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        The coach had trouble hearing these words. Listen slowly, then say the word yourself. It turns green when it is heard clearly.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <PronunciationCard key={item.word} item={item} speech={speech} listen={listen} />
        ))}
      </div>
      <NoMicNote listen={listen} />
    </div>
  );
}

function PronunciationCard({ item, speech, listen }: { item: PronunciationItem; speech: Speak; listen: Listen }) {
  const id = `say-${item.word}`;
  const [result, setResult] = useState<{ ok: boolean; heard: string } | null>(null);
  const listening = listen.listeningId === id;

  async function tryIt() {
    if (listening) return listen.stop();
    const heard: Heard | null = await listen.listen(id);
    if (!heard) return setResult({ ok: false, heard: "nothing" });
    const target = toWords(item.word)[0]!;
    const ok = heard.alternatives.some((alt) => toWords(alt).includes(target));
    setResult({ ok, heard: heard.alternatives[0]! });
  }

  return (
    <div className={cn("rounded-xl border bg-card p-4 transition-colors", result?.ok && "border-emerald-500/50 bg-emerald-500/5")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-lg font-semibold">{item.word}</p>
          <p className="text-[13px] text-muted-foreground">Heard with {Math.round(item.confidence * 100)}% certainty</p>
        </div>
        {result?.ok && <Check className="size-5 text-emerald-700 dark:text-emerald-400" />}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">&ldquo;…{item.context}…&rdquo;</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <ListenButton id={`${id}-slow`} text={item.word} speech={speech} rate={0.6} label="Slow" />
        <ListenButton id={`${id}-play`} text={item.context} speech={speech} rate={0.9} label="In a sentence" />
        {listen.supported && (
          <Button type="button" size="sm" variant={listening ? "destructive" : "default"} onClick={tryIt}>
            {listening ? <Square data-icon="inline-start" /> : <Mic data-icon="inline-start" />}
            {listening ? "Stop" : "Try it"}
          </Button>
        )}
      </div>
      <div role="status">{result && (
        <p className={cn("mt-2 text-sm", result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-300 dark:text-amber-400")}>
          {result.ok ? "Clear! The coach heard it." : `Heard: “${result.heard}”. Listen again and try once more.`}
        </p>
      )}</div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>;
}
