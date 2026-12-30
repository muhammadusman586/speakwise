import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft, ChevronDown, Gauge } from "lucide-react";
import { DeleteCall } from "@/components/app/delete-call";
import { TimeZoneSync } from "@/components/app/time-zone-sync";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/landing/logo";
import { highlightSentence, reportFixes, retryQuestion, type ReportFix } from "@/lib/report-fixes";
import { duration } from "@/lib/duration";
import { learnerTimeZone } from "@/lib/learner-time-zone";
import { SKILLS } from "@/lib/stats";
import { Fix, Pronunciation } from "@/components/learn/learn-sections";
import { LanguagePending, RetryAnalysis } from "@/components/learn/language-status";
import { LoadError } from "@/components/app/load-error";
import { api, isNotFound, type LanguageFeedback, type NotebookItem, type PracticeSession, type Report, type Scenario, type TranscriptSegment } from "@/lib/api";
import { CEFR_NAME as CEFR, LEVELS } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { VoiceOrb } from "@/components/app/voice-orb";
import { ScenarioIcon } from "@/app/dashboard/scenario-icon";
import { StartButton } from "@/app/dashboard/start-button";
import { ReportPending } from "./report-pending";
import { CallReplay } from "@/components/learn/call-replay";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = { title: "Call report" };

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
  } catch (e) {
    if (isNotFound(e)) notFound();
    return <main id="main" tabIndex={-1} className="mx-auto flex min-h-screen w-full max-w-[1120px] flex-col justify-center p-4"><LoadError /></main>;
  }
  const scenario = scenarios.find((s) => s.id === session.scenarioId);

  const language = session.report?.language;
  const notebook = language?.status === "ready" && (language.corrections.length || language.wordUpgrades.length)
    ? await api<{ items: NotebookItem[] }>("/api/notebook", { token }).catch(() => null)
    : null;
  const fixes = language?.status === "ready" ? reportFixes(language, notebook?.items ?? []) : [];
  const timeZone = await learnerTimeZone();
  const date = new Date(session.createdAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric", timeZone });

  return (
    <div className="relative isolate flex min-h-screen flex-col has-[[data-deleting-call]]:[&>main]:hidden">
      <TimeZoneSync shown={timeZone} />
      <div aria-hidden className="hero-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px]" />
      <header className="sticky top-0 z-20 border-b border-ink/[0.06] bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[792px] items-center justify-between px-4">
          <Logo />
          <div className="flex items-center gap-2">
            <DeleteCall sessionId={session.id} fromReport />
            <ThemeToggle />
            <Link href="/dashboard" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "btn-quiet h-8 px-3 text-[13px]")}>
              <ArrowLeft data-icon="inline-start" /> <span className="max-sm:sr-only">Dashboard</span>
            </Link>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[792px] flex-1 px-4 py-6 wrap-anywhere">
        <h1 className="flex items-center gap-2 text-[13px] text-[var(--text-2)]">
          <span className="sr-only">Call report</span>
          <ScenarioIcon id={session.scenarioId} className="size-6 rounded-md [&_svg]:size-3.5" />
          <span className="truncate font-semibold text-foreground">{scenario?.title ?? session.scenarioId}</span>
          <time className="shrink-0" dateTime={session.createdAt}>{date}</time>
          {session.report && (
            <span className="ml-auto shrink-0 font-medium tabular-nums">
              <span className="sr-only">overall score</span>
              <strong className="text-lg text-foreground">{session.report.scores.overall}</strong> / 100
            </span>
          )}
        </h1>
        {session.status !== "completed" || !session.report ? (
          <>
            <h2 className="title mt-4 text-2xl">Your feedback</h2>
            {session.status === "completed" ? (
              <Card className="mt-8 items-center gap-4 px-6 py-12 text-center">
                <p className="font-medium">Nothing was said. There’s no speech to score.</p>
                <StartButton scenarioId={session.scenarioId} label="Start a new call" size="default" />
              </Card>
            ) : (
              <ReportPending sessionId={session.id} />
            )}
          </>
        ) : (
          <ReportView
            sessionId={session.id}
            report={session.report}
            fixes={fixes}
            focus={session.focus}
            role={session.targetRole}
            transcript={transcript}
            hintsUsed={session.hintsUsed ?? 0}
            placement={scenario?.kind === "placement"}
          />
        )}
      </main>
    </div>
  );
}

const CEFR_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

function PlacementResult({ language }: { language: LanguageFeedback | null | undefined }) {
  if (language?.status !== "ready") {
    return (
      <Card className="panel-glow mt-6 gap-2 p-6">
        <p className="flex items-center gap-2 text-[13px] font-medium text-brand-text"><Gauge className="size-4" /> Level check</p>
        <p className="text-[18px] font-semibold">
          {language?.status === "skipped"
            ? "We need a bit more speech to estimate your level"
            : language?.status === "failed"
              ? "We could not estimate your level this time"
              : "Working out your level…"}
        </p>
        {language?.status === "skipped" && (
          <p className="text-[13px] text-[var(--text-3)]">Try the level check again and answer each question in two or three full sentences.</p>
        )}
      </Card>
    );
  }
  const coached = language.level === "A1" ? "A2" : language.level === "C2" ? "C1" : language.level;
  const info = LEVELS.find((l) => l.id === coached)!;
  const idx = CEFR_ORDER.indexOf(language.level);
  return (
    <Card className="panel-glow mt-6 gap-0 p-0">
      <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center md:p-8">
        <div>
          <p className="flex items-center gap-2 text-[13px] font-medium text-brand-text"><Gauge className="size-4" /> Your English level</p>
          <p className="title mt-3 text-[32px]">
            {language.level} <span className="text-[var(--text-3)]">· {CEFR[language.level]}</span>
          </p>
          <p className="mt-2 max-w-xl text-[14px] text-[var(--text-2)]">{info.canDo}</p>
          <p className="mt-2 max-w-xl text-[13px] text-[var(--text-3)]">
            From now on your coach {info.coach.charAt(0).toLowerCase() + info.coach.slice(1)} You can change your level any time.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/practice" className={cn(buttonVariants(), "btn-brand")}>Start practising at {coached}</Link>
          <Link href="/dashboard/settings" className={cn(buttonVariants({ variant: "ghost" }), "btn-quiet")}>Level settings</Link>
        </div>
      </div>
      <div className="grid grid-cols-6 gap-2 border-t border-ink/[0.06] px-6 py-5 md:px-8">
        {CEFR_ORDER.map((l, i) => (
          <div key={l}>
            <div className={cn("h-1.5 rounded-full", i <= idx ? "bg-gradient-to-r from-[#4ea7fc] to-[#a8a7ff] shadow-[0_0_10px_#7170ff88]" : "bg-ink/[0.07]")} />
            <p className={cn("mt-2 text-[13px]", i === idx ? "font-medium text-foreground" : "text-[var(--text-4)]")}>{l}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

const tone = (n: number) => (n >= 80 ? "text-emerald-700 dark:text-emerald-400" : n >= 60 ? "text-amber-700 dark:text-amber-300" : "text-danger-text");
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

function Disclosure({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group/disclosure border-t border-ink/10">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="size-4 shrink-0 text-[var(--text-3)] group-open/disclosure:rotate-180" />
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}

function Corrections({ fixes, transcript }: { fixes: ReportFix[]; transcript: TranscriptSegment[] }) {
  const [first, ...rest] = fixes;
  if (!first) {
    const sentence = highlightSentence(transcript);
    return (
      <Card className="mt-4 items-start p-5 sm:p-7">
        <h2 className="text-lg font-semibold">{sentence ? "A line to keep" : "No fixes this time"}</h2>
        {sentence && <p className="text-[22px] leading-snug">{sentence}</p>}
        <Link href="/dashboard/practice" className={cn(buttonVariants(), "btn-brand min-h-11")}>Try a harder question</Link>
      </Card>
    );
  }

  const rows = rest.map((fix, i) => (
    <Disclosure key={i} title={fix.corrected}>
      <Fix fix={fix} />
    </Disclosure>
  ));
  return (
    <>
      <Card className="mt-4 p-5 sm:p-7">
        <h2 className="text-lg font-semibold tracking-tight">Fix this first</h2>
        <Fix first fix={first} prompt={retryQuestion(first, transcript)} />
      </Card>
      {rest.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 text-sm font-semibold">{rest.length === 1 ? "One more fix" : "Two more fixes"}</h2>
          {rows.slice(0, 2)}
          {rest.length > 2 && <Disclosure title={`See all ${fixes.length} fixes`}>{rows.slice(2)}</Disclosure>}
        </section>
      )}
    </>
  );
}

function ReportView({
  sessionId,
  report,
  transcript,
  fixes,
  focus,
  role,
  hintsUsed,
  placement,
}: {
  sessionId: string;
  report: Report;
  transcript: TranscriptSegment[];
  fixes: ReportFix[];
  focus?: string | null;
  role: string;
  hintsUsed: number;
  placement: boolean;
}) {
  const { scores, metrics: m } = report;
  const fillers = Object.entries(m.fillers.breakdown).sort((a, b) => b[1] - a[1]);
  const hedges = Object.entries(m.hedges.breakdown).sort((a, b) => b[1] - a[1]);
  const lang = report.language;
  const ready = lang?.status === "ready" ? lang : null;
  const pronunciation = report.pronunciation;
  const languageHint = lang?.status === "pending" ? "Checking…" : lang?.status === "skipped" ? "Speak more to score" : null;

  const stats = [
    { label: "Words per minute", value: m.wordsPerMinute, note: m.wordsPerMinute < 120 ? "A bit slow" : m.wordsPerMinute > 160 ? "A bit fast" : "In range" },
    { label: "Speaking time", value: duration(m.speakingTimeSec) },
    { label: "Filler words", value: m.fillers.total },
    { label: "Long pauses", value: m.pauses.longPauses },
    { label: "Unsure words", value: m.hedges.total },
    { label: "Avg. reply delay", value: m.pauses.avgResponseDelaySec === null ? "–" : `${m.pauses.avgResponseDelaySec}s` },
  ];

  return (
    <>
      {placement && <PlacementResult language={lang} />}
      {ready ? (
        <Corrections fixes={fixes} transcript={transcript} />
      ) : (
        <section className="mt-4">
          {lang?.status === "pending" && <LanguagePending sessionId={sessionId} startedAt={lang.startedAt} />}
          {lang?.status === "failed" && <RetryAnalysis sessionId={sessionId} message="The English check didn't finish." />}
          {lang?.status === "skipped" && <p className="text-sm">{lang.reason}</p>}
          {!lang && <RetryAnalysis sessionId={sessionId} message="This call was scored before grammar feedback existed." />}
          {lang?.status !== "pending" && report.practiseNext[0] && <p className="mt-3 text-base">{report.practiseNext[0]}</p>}
        </section>
      )}
      {report.technical && <SolutionCard result={report.technical} />}
      <CallReplay key={sessionId} sessionId={sessionId} checkStatus={lang?.status} />

      <div className="mt-6 border-b border-ink/10">
        <Disclosure title="Numbers">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {stats.map((stat) => (
              <div key={stat.label}>
                <p className="text-[13px] text-[var(--text-2)]">{stat.label}</p>
                <p className="text-xl font-semibold tabular-nums">{stat.value}</p>
                {stat.note && <p className="text-[13px] text-[var(--text-3)]">{stat.note}</p>}
              </div>
            ))}
          </div>
          <div className="mt-6 space-y-4">
            {SKILLS.map(({ key, label, hint }) => {
              const v = scores[key] ?? null;
              const language = key === "grammar" || key === "structure";
              return (
                <div key={key} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-4">
                  <div>
                    <p className="text-[13px] font-medium">{label}</p>
                    <p className="text-[13px] text-[var(--text-3)]">{(language && v === null && languageHint) || hint}</p>
                  </div>
                  <div className={cn("bar-track", v === null && "opacity-40")} role="img" aria-label={`${label} ${v ?? "no score"} out of 100`}>
                    <div className={cn("bar-fill", v === null ? "" : v >= 80 ? "bar-good" : v >= 60 ? "bar-mid" : "bar-low")} style={{ width: `${v ?? 0}%` }} />
                  </div>
                  <span className={cn("text-right text-[14px] font-semibold tabular-nums", v === null ? "text-[var(--text-4)]" : tone(v))}>{v ?? "–"}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-5 space-y-2 text-sm text-[var(--text-2)]">
            {ready && <p dir="auto">{ready.summary}</p>}
            {ready && <p dir="auto">{ready.structureFeedback}</p>}
            {role && <p>{role}</p>}
            {focus && <p>Drill focus · {focus}</p>}
            {hintsUsed > 0 && <p>{hintsUsed} hint{hintsUsed === 1 ? "" : "s"} used</p>}
            {ready && <p>{ready.level} · {CEFR[ready.level]}</p>}
            {fillers.length > 0 && <p>Fillers · {fillers.map(([word, n]) => `${word} ×${n}`).join(", ")}</p>}
            {hedges.length > 0 && <p>Unsure words · {hedges.map(([word, n]) => `${word} ×${n}`).join(", ")}</p>}
            {report.practiseNext.map((tip, i) => (ready || i > 0 || lang?.status === "pending") && <p key={i}>{tip}</p>)}
          </div>
        </Disclosure>
        <Disclosure title="Pronunciation">
          {pronunciation ? <Pronunciation items={pronunciation} /> : <p className="text-sm">No pronunciation feedback for this call.</p>}
        </Disclosure>
        <Disclosure title="Transcript">
          <div className="space-y-4">
            {transcript.map((t, i) =>
              t.speaker === "user" ? (
                <div key={i} className="flex flex-col items-end gap-1">
                  <span className="text-[13px] tabular-nums text-[var(--text-4)]">You · {clock(t.start)}</span>
                  <p className="max-w-[80%] rounded-2xl rounded-tr-md bg-gradient-to-b from-[#7170ff]/25 to-[#7170ff]/10 px-3.5 py-2 text-[13.5px] leading-relaxed ring-1 ring-[#7170ff]/25">{t.text}</p>
                </div>
              ) : (
                <div key={i} className="flex items-start gap-2.5">
                  <VoiceOrb size={22} rings={false} className="mt-5 shrink-0" />
                  <div className="flex flex-col gap-1">
                    <span className="text-[13px] tabular-nums text-[var(--text-4)]">Coach · {clock(t.start)}</span>
                    <p className="max-w-[80%] rounded-2xl rounded-tl-md bg-ink/[0.045] px-3.5 py-2 text-[13.5px] leading-relaxed text-[var(--text-2)] ring-1 ring-ink/[0.07]">{t.text}</p>
                  </div>
                </div>
              ),
            )}
          </div>
        </Disclosure>
      </div>
      <Link href="/dashboard/practice" className={cn(buttonVariants({ variant: "ghost" }), "mt-4 min-h-11")}>Practise again</Link>
    </>
  );
}

function SolutionCard({ result }: { result: NonNullable<Report["technical"]> }) {
  const { passed, total, fatalError } = result;
  const solved = passed !== null && !fatalError && passed === total;
  const status =
    passed === null ? "Tests were not run" : fatalError ? "The code did not run" : `${passed} of ${total} tests passed`;
  return (
    <Card className="mt-6 gap-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold">Your solution · {result.problemTitle}</h2>
          <p className="mt-1 text-[13px] text-[var(--text-3)]">
            The scores above are about how you explained it. This is the code you ended with.
          </p>
        </div>
        <span
          className={cn(
            "chip",
            solved ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
          )}
        >
          {status}
        </span>
      </div>
      {fatalError && <p className="text-[13px] text-danger-text">{fatalError}</p>}
      <pre className="max-h-[360px] overflow-auto rounded-lg border border-ink/[0.06] bg-ink/[0.03] p-4 font-mono text-[13px] leading-relaxed">
        <code>{result.code}</code>
      </pre>
    </Card>
  );
}
