import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft, Gauge, GraduationCap, LifeBuoy, Lightbulb, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Logo } from "@/components/landing/logo";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BetterAnswers, GrammarFixes, Pronunciation, WordUpgrades } from "@/components/learn/learn-sections";
import { LanguagePending, RetryAnalysis } from "@/components/learn/language-status";
import { api, type LanguageFeedback, type PracticeSession, type Report, type Scenario, type TranscriptSegment } from "@/lib/api";
import { CEFR_NAME as CEFR, LEVELS } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { ReportPending } from "./report-pending";

export default async function SessionReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { getToken } = await auth.protect();
  const token = await getToken();

  let session: PracticeSession;
  let transcript: TranscriptSegment[];
  let scenarios: Scenario[];
  try {
    [{ session }, { transcript }, { scenarios }] = await Promise.all([
      api<{ session: PracticeSession }>(`/api/sessions/${id}`, { token }),
      api<{ transcript: TranscriptSegment[] }>(`/api/sessions/${id}/transcript`, { token }),
      api<{ scenarios: Scenario[] }>("/api/scenarios"),
    ]);
  } catch {
    notFound();
  }
  const scenario = scenarios.find((s) => s.id === session.scenarioId);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Logo />
          <Link href="/dashboard" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <ArrowLeft data-icon="inline-start" /> Dashboard
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <p className="text-sm text-muted-foreground">
          {scenario?.title ?? session.scenarioId} · {session.targetRole} · {new Date(session.createdAt).toLocaleString("en-PK")}
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Your feedback</h1>

        {session.status !== "completed" || !session.report ? (
          <ReportPending sessionId={session.id} />
        ) : (
          <>
            {scenario?.kind === "placement" && <PlacementResult language={session.report.language} />}
            <ReportView sessionId={session.id} report={session.report} transcript={transcript} hintsUsed={session.hintsUsed ?? 0} />
          </>
        )}

        {session.report && (
          <div className="mt-10 flex justify-center">
            <Link href="/dashboard/practice" className={buttonVariants({ size: "lg" })}>
              <RotateCcw data-icon="inline-start" /> Practise again
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

const skillRows: { key: keyof Report["scores"]; label: string; hint: string; language?: boolean }[] = [
  { key: "fluency", label: "Fluency", hint: "Fewer filler words" },
  { key: "pace", label: "Pace", hint: "120–160 words per minute" },
  { key: "pauses", label: "Pauses", hint: "Few long silences" },
  { key: "confidence", label: "Confidence", hint: "Little hedging" },
  { key: "clarity", label: "Clarity", hint: "Clearly heard words" },
  { key: "grammar", label: "Grammar", hint: "Correct sentences", language: true },
  { key: "structure", label: "Structure", hint: "Clear, organised answers", language: true },
];

/** The level check's result, shown above the normal report. */
function PlacementResult({ language }: { language: LanguageFeedback | null | undefined }) {
  if (language?.status !== "ready") {
    return (
      <Card className="mt-8 bg-primary/5 ring-primary/20">
        <CardHeader>
          <CardDescription className="flex items-center gap-2 text-primary"><Gauge className="size-4" /> Level check</CardDescription>
          <CardTitle>
            {language?.status === "skipped"
              ? "We need a bit more speech to estimate your level"
              : language?.status === "failed"
                ? "We could not estimate your level this time"
                : "Working out your level…"}
          </CardTitle>
          {language?.status === "skipped" && (
            <CardDescription>Try the level check again and answer each question in two or three full sentences.</CardDescription>
          )}
        </CardHeader>
      </Card>
    );
  }
  // A1 and C2 are coached as A2 and C1.
  const coached = language.level === "A1" ? "A2" : language.level === "C2" ? "C1" : language.level;
  const info = LEVELS.find((l) => l.id === coached)!;
  return (
    <Card className="mt-8 bg-primary/5 ring-primary/20">
      <CardHeader>
        <CardDescription className="flex items-center gap-2 text-primary"><Gauge className="size-4" /> Your English level</CardDescription>
        <CardTitle className="flex flex-wrap items-center gap-3 text-3xl">
          <Badge className="h-auto px-3 py-1 text-xl">{language.level}</Badge> {CEFR[language.level]}
        </CardTitle>
        <CardDescription className="text-base text-foreground">{info.canDo}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <p className="text-muted-foreground">
          From now on your coach {info.coach.charAt(0).toLowerCase() + info.coach.slice(1)} You can change your level any time.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/practice" className={buttonVariants()}>Start practising at {coached}</Link>
          <Link href="/dashboard/settings" className={buttonVariants({ variant: "outline" })}>Level &amp; language settings</Link>
        </div>
      </CardContent>
    </Card>
  );
}

const tone = (n: number) => (n >= 80 ? "text-emerald-600" : n >= 60 ? "text-amber-600" : "text-destructive");
const fmt = (sec: number) => `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`;

function ReportView({
  sessionId,
  report,
  transcript,
  hintsUsed,
}: {
  sessionId: string;
  report: Report;
  transcript: TranscriptSegment[];
  hintsUsed: number;
}) {
  const { scores, metrics: m } = report;
  const fillers = Object.entries(m.fillers.breakdown).sort((a, b) => b[1] - a[1]);
  const hedges = Object.entries(m.hedges.breakdown).sort((a, b) => b[1] - a[1]);
  const lang = report.language;
  const ready = lang?.status === "ready" ? lang : null;
  const pronunciation = report.pronunciation;
  const languageHint = lang?.status === "pending" ? "Checking…" : lang?.status === "skipped" ? "Speak more to score" : null;

  const notReady = (what: string) => (
    <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
      {lang?.status === "pending" ? `${what} will appear when your coach finishes checking your English.` : `${what} needs the English check above.`}
    </p>
  );

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardDescription>Overall score</CardDescription>
          <CardTitle className={cn("text-6xl font-bold tabular-nums", tone(scores.overall))}>
            {scores.overall}
            <span className="text-2xl text-muted-foreground">/100</span>
          </CardTitle>
          {ready && (
            <div className="pt-2">
              <Badge className="text-sm">
                {ready.level} · {CEFR[ready.level]}
              </Badge>
              <p className="mt-1 text-xs text-muted-foreground">Estimated spoken English level</p>
            </div>
          )}
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 text-sm">
          <Stat label="Words per minute" value={m.wordsPerMinute} />
          <Stat label="Speaking time" value={fmt(m.speakingTimeSec)} />
          <Stat label="Filler words" value={m.fillers.total} />
          <Stat label="Long pauses" value={m.pauses.longPauses} />
          <Stat label="Hedges" value={m.hedges.total} />
          <Stat label="Avg. reply delay" value={m.pauses.avgResponseDelaySec === null ? "–" : `${m.pauses.avgResponseDelaySec}s`} />
          {hintsUsed > 0 && (
            <p className="col-span-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <LifeBuoy className="size-3.5" /> You used {hintsUsed} hint{hintsUsed === 1 ? "" : "s"}. Aim for fewer next time.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Skill breakdown</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {skillRows.map(({ key, label, hint, language }) => {
            const v = scores[key];
            return (
              <div key={key} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3 text-sm">
                <div>
                  <p className="font-medium">{label}</p>
                  <p className="text-xs text-muted-foreground">{(language && v === null && languageHint) || hint}</p>
                </div>
                <Progress value={v ?? 0} className={cn(v === null && "opacity-30")} />
                <span className={cn("text-right font-semibold tabular-nums", v === null ? "text-muted-foreground" : tone(v))}>
                  {v ?? "–"}
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <section className="lg:col-span-3">
        {lang?.status === "pending" && <LanguagePending sessionId={sessionId} startedAt={lang.startedAt} />}
        {lang?.status === "failed" && <RetryAnalysis sessionId={sessionId} message="The English check didn't finish." />}
        {lang?.status === "skipped" && (
          <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">{lang.reason}</p>
        )}
        {lang === undefined && <RetryAnalysis sessionId={sessionId} message="This call was scored before grammar feedback existed." />}
        {ready && (
          <Card className="border-primary/30 bg-primary/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="size-5 text-primary" /> Your coach says
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p dir="auto">{ready.summary}</p>
              <p className="text-muted-foreground">
                <strong className="text-foreground">Structure tip:</strong> <span dir="auto">{ready.structureFeedback}</span>
              </p>
            </CardContent>
          </Card>
        )}
      </section>

      <Card className="lg:col-span-3">
        <Tabs defaultValue="fixes">
          <CardHeader className="pb-0">
            <CardTitle>Learn from this call</CardTitle>
            <CardDescription>Fix your mistakes, hear better answers and practise them out loud.</CardDescription>
            <div className="-mx-1 overflow-x-auto pt-3">
              <TabsList>
                <TabsTrigger value="fixes">Grammar fixes{ready && <Count n={ready.corrections.length} />}</TabsTrigger>
                <TabsTrigger value="better">Say it better{ready && <Count n={ready.betterAnswers.length} />}</TabsTrigger>
                <TabsTrigger value="pronunciation">Pronunciation{pronunciation && <Count n={pronunciation.length} />}</TabsTrigger>
                <TabsTrigger value="words">Word upgrades{ready && <Count n={ready.wordUpgrades.length} />}</TabsTrigger>
                <TabsTrigger value="transcript">Transcript</TabsTrigger>
              </TabsList>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <TabsContent value="fixes">{ready ? <GrammarFixes corrections={ready.corrections} /> : notReady("Grammar fixes")}</TabsContent>
            <TabsContent value="better">{ready ? <BetterAnswers answers={ready.betterAnswers} /> : notReady("Better answers")}</TabsContent>
            <TabsContent value="pronunciation">
              {pronunciation ? (
                <Pronunciation items={pronunciation} />
              ) : (
                <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Pronunciation feedback is available for calls made from now on.
                </p>
              )}
            </TabsContent>
            <TabsContent value="words">{ready ? <WordUpgrades upgrades={ready.wordUpgrades} /> : notReady("Word upgrades")}</TabsContent>
            <TabsContent value="transcript" className="space-y-3">
              {transcript.map((t, i) => (
                <div key={i} className="grid grid-cols-[3.5rem_1fr] gap-3 text-sm">
                  <span className="pt-0.5 text-xs tabular-nums text-muted-foreground">{fmt(t.start)}</span>
                  <p>
                    <span className={cn("font-medium", t.speaker === "user" ? "text-primary" : "")}>
                      {t.speaker === "user" ? "You" : "AI"}:
                    </span>{" "}
                    {t.text}
                  </p>
                </div>
              ))}
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      <Card className={cn(fillers.length || hedges.length ? "lg:col-span-2" : "lg:col-span-3")}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lightbulb className="size-5 text-primary" /> Practise next
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {report.practiseNext.map((tip) => <li key={tip}>{tip}</li>)}
          </ol>
        </CardContent>
      </Card>

      {(fillers.length > 0 || hedges.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>Words to watch</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {fillers.map(([w, n]) => <Badge key={w} variant="outline">&ldquo;{w}&rdquo; × {n}</Badge>)}
            {hedges.map(([w, n]) => <Badge key={w} variant="secondary">&ldquo;{w}&rdquo; × {n}</Badge>)}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className="ml-1 rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{n}</span>;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}
