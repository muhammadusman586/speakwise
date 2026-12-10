import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft, Lightbulb, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Logo } from "@/components/landing/logo";
import { api, type PracticeSession, type Report, type Scenario, type TranscriptSegment } from "@/lib/api";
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
          <ReportView report={session.report} transcript={transcript} />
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

const skillRows: { key: keyof Report["scores"]; label: string; hint: string }[] = [
  { key: "fluency", label: "Fluency", hint: "Fewer filler words" },
  { key: "pace", label: "Pace", hint: "120–160 words per minute" },
  { key: "pauses", label: "Pauses", hint: "Few long silences" },
  { key: "confidence", label: "Confidence", hint: "Little hedging" },
  { key: "clarity", label: "Clarity", hint: "Clearly heard words" },
  { key: "grammar", label: "Grammar", hint: "Coming soon" },
  { key: "structure", label: "Structure", hint: "Coming soon" },
];

const tone = (n: number) => (n >= 80 ? "text-emerald-600" : n >= 60 ? "text-amber-600" : "text-destructive");
const fmt = (sec: number) => `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`;

function ReportView({ report, transcript }: { report: Report; transcript: TranscriptSegment[] }) {
  const { scores, metrics: m } = report;
  const fillers = Object.entries(m.fillers.breakdown).sort((a, b) => b[1] - a[1]);
  const hedges = Object.entries(m.hedges.breakdown).sort((a, b) => b[1] - a[1]);

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardDescription>Overall score</CardDescription>
          <CardTitle className={cn("text-6xl font-bold tabular-nums", tone(scores.overall))}>
            {scores.overall}
            <span className="text-2xl text-muted-foreground">/100</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 text-sm">
          <Stat label="Words per minute" value={m.wordsPerMinute} />
          <Stat label="Speaking time" value={fmt(m.speakingTimeSec)} />
          <Stat label="Filler words" value={m.fillers.total} />
          <Stat label="Long pauses" value={m.pauses.longPauses} />
          <Stat label="Hedges" value={m.hedges.total} />
          <Stat label="Avg. reply delay" value={m.pauses.avgResponseDelaySec === null ? "–" : `${m.pauses.avgResponseDelaySec}s`} />
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Skill breakdown</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {skillRows.map(({ key, label, hint }) => {
            const v = scores[key];
            return (
              <div key={key} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3 text-sm">
                <div>
                  <p className="font-medium">{label}</p>
                  <p className="text-xs text-muted-foreground">{hint}</p>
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

      <Card className="lg:col-span-3 border-primary/30 bg-primary/5">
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
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Words to watch</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {fillers.map(([w, n]) => <Badge key={w} variant="outline">&ldquo;{w}&rdquo; × {n}</Badge>)}
            {hedges.map(([w, n]) => <Badge key={w} variant="secondary">&ldquo;{w}&rdquo; × {n}</Badge>)}
          </CardContent>
        </Card>
      )}

      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>Transcript</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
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
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}
