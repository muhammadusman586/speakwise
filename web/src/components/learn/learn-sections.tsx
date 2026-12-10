"use client";

import { useState } from "react";
import { ArrowRight, Check, Mic, Square, Volume2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { BetterAnswer, Correction, PronunciationItem, WordUpgrade } from "@/lib/api";
import { compareSpeech, toWords, useListen, useSpeak, type Heard } from "@/hooks/use-speech";
import { cn } from "@/lib/utils";

type Speak = ReturnType<typeof useSpeak>;
type Listen = ReturnType<typeof useListen>;

function ListenButton({ id, text, speech, rate, label = "Listen" }: { id: string; text: string; speech: Speak; rate?: number; label?: string }) {
  if (!speech.supported) return null;
  const playing = speech.speakingId === id;
  return (
    <Button type="button" size="sm" variant="outline" onClick={() => speech.speak(id, text, rate)} aria-pressed={playing}>
      {playing ? <Square data-icon="inline-start" /> : <Volume2 data-icon="inline-start" />}
      {playing ? "Stop" : label}
    </Button>
  );
}

function NoMicNote({ listen }: { listen: Listen }) {
  if (listen.error) return <p className="text-xs text-destructive">{listen.error}</p>;
  if (!listen.supported) return <p className="text-xs text-muted-foreground">Speaking practice works in Chrome, Edge and Safari.</p>;
  return null;
}

const TYPE_LABEL: Record<Correction["type"], string> = {
  grammar: "Grammar",
  tense: "Tense",
  article: "Article",
  preposition: "Preposition",
  "word-choice": "Word choice",
  "word-order": "Word order",
  plural: "Singular / plural",
  other: "Other",
};

/* ---------- Grammar fixes ---------- */

export function GrammarFixes({ corrections }: { corrections: Correction[] }) {
  const speech = useSpeak();
  if (!corrections.length) {
    return <Empty>No grammar mistakes found in this call. Well done!</Empty>;
  }
  return (
    <ol className="space-y-3">
      {corrections.map((c, i) => (
        <li key={i} className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="secondary">{TYPE_LABEL[c.type]}</Badge>
            <ListenButton id={`fix-${i}`} text={c.corrected} speech={speech} label="Hear it" />
          </div>
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <p className="flex gap-2 rounded-lg bg-destructive/5 px-3 py-2">
              <X className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span className="text-muted-foreground line-through decoration-destructive/50">{c.original}</span>
            </p>
            <ArrowRight className="hidden size-4 text-muted-foreground sm:block" />
            <p className="flex gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 font-medium">
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              <span>{c.corrected}</span>
            </p>
          </div>
          <p dir="auto" className="mt-2 text-sm text-muted-foreground">{c.explanation}</p>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Say it better (shadowing) ---------- */

export function BetterAnswers({ answers }: { answers: BetterAnswer[] }) {
  const speech = useSpeak();
  const listen = useListen();
  if (!answers.length) return <Empty>Nothing to rewrite this time.</Empty>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        <strong className="text-foreground">Shadowing:</strong> press <em>Listen</em>, then <em>Say it</em> and repeat the better answer out loud. Do it
        3 times; it trains your mouth and your grammar together.
      </p>
      {answers.map((a, i) => (
        <BetterAnswerCard key={i} id={`better-${i}`} answer={a} speech={speech} listen={listen} />
      ))}
      <NoMicNote listen={listen} />
    </div>
  );
}

function BetterAnswerCard({ id, answer, speech, listen }: { id: string; answer: BetterAnswer; speech: Speak; listen: Listen }) {
  const [attempt, setAttempt] = useState<ReturnType<typeof compareSpeech> | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const listening = listen.listeningId === id;

  async function practise() {
    if (listening) return listen.stop();
    const heard = await listen.listen(id, { continuous: true });
    if (!heard) return;
    const result = compareSpeech(answer.improved, heard.alternatives[0]!);
    setAttempt(result);
    setBest((b) => Math.max(b ?? 0, result.score));
  }

  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Question</p>
      <p className="mt-1 text-sm font-medium">{answer.question}</p>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg bg-muted/60 p-3">
          <p className="text-xs font-medium text-muted-foreground">You said</p>
          <p className="mt-1 text-sm text-muted-foreground">{answer.original}</p>
        </div>
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-xs font-medium text-primary">Say it like this</p>
          <p className="mt-1 text-sm leading-relaxed">
            {attempt
              ? attempt.words.map((w, i) => (
                  <span key={i} className={cn(!w.said && "rounded bg-amber-500/20 text-amber-800 dark:text-amber-300")}>
                    {w.word}{" "}
                  </span>
                ))
              : answer.improved}
          </p>
        </div>
      </div>
      <p dir="auto" className="mt-2 text-xs text-muted-foreground">{answer.why}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ListenButton id={`${id}-play`} text={answer.improved} speech={speech} rate={0.85} />
        {listen.supported && (
          <Button type="button" size="sm" variant={listening ? "destructive" : "default"} onClick={practise}>
            {listening ? <Square data-icon="inline-start" /> : <Mic data-icon="inline-start" />}
            {listening ? "Done" : "Say it"}
          </Button>
        )}
        {attempt && (
          <span className="text-sm">
            <strong className={cn(attempt.score >= 85 ? "text-emerald-600" : attempt.score >= 60 ? "text-amber-600" : "text-destructive")}>
              {attempt.score}% match
            </strong>
            {best !== null && best > attempt.score && <span className="text-muted-foreground"> · best {best}%</span>}
            {attempt.score < 100 && <span className="text-muted-foreground"> · highlighted words were missed</span>}
          </span>
        )}
      </div>
    </div>
  );
}

/* ---------- Pronunciation ---------- */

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
          <p className="text-xs text-muted-foreground">Heard with {Math.round(item.confidence * 100)}% certainty</p>
        </div>
        {result?.ok && <Check className="size-5 text-emerald-600" />}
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
      {result && (
        <p className={cn("mt-2 text-sm", result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400")}>
          {result.ok ? "Clear! The coach heard it." : `Heard: “${result.heard}”. Listen again and try once more.`}
        </p>
      )}
    </div>
  );
}

/* ---------- Word upgrades ---------- */

export function WordUpgrades({ upgrades }: { upgrades: WordUpgrade[] }) {
  const speech = useSpeak();
  if (!upgrades.length) return <Empty>Your word choice was good. No upgrades this time.</Empty>;
  return (
    <div className="divide-y rounded-xl border bg-card">
      {upgrades.map((u, i) => (
        <div key={i} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,14rem)_1fr_auto] sm:items-center">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground line-through decoration-muted-foreground/40">{u.original}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" />
            <span className="font-semibold text-primary">{u.better}</span>
          </p>
          <p className="text-sm text-muted-foreground">{u.example}</p>
          <ListenButton id={`word-${i}`} text={u.example} speech={speech} />
        </div>
      ))}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>;
}
