import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft, Gauge, LifeBuoy, Lightbulb, RotateCcw } from "lucide-react";
import { DeleteCall } from "@/components/app/delete-call";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/landing/logo";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BetterAnswers, GrammarFixes, Pronunciation, WordUpgrades } from "@/components/learn/learn-sections";
import { LanguagePending, RetryAnalysis } from "@/components/learn/language-status";
import { LoadError } from "@/components/app/load-error";
import { api, isNotFound, type LanguageFeedback, type PracticeSession, type Report, type Scenario, type TranscriptSegment } from "@/lib/api";
import { CEFR_NAME as CEFR, LEVELS } from "@/lib/levels";
import { cn } from "@/lib/utils";
import { ScoreRing, VoiceOrb } from "@/components/app/voice-orb";
import { ScenarioIcon } from "@/app/dashboard/scenario-icon";
import { StartButton } from "@/app/dashboard/start-button";
import { ReportPending } from "./report-pending";
import { CallReplay } from "@/components/learn/call-replay";
import { ThemeToggle } from "@/components/theme-toggle";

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
    return <main className="mx-auto flex min-h-screen w-full max-w-[1120px] flex-col justify-center p-4"><LoadError /></main>;
  }
  const scenario = scenarios.find((s) => s.id === session.scenarioId);

  const date = new Date(session.createdAt).toLocaleString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <div className="relative isolate flex min-h-screen flex-col has-[[data-deleting-call]]:[&>main]:hidden">
      <div aria-hidden className="hero-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px]" />
      <header className="sticky top-0 z-20 border-b border-ink/[0.06] bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-4 md:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <DeleteCall sessionId={session.id} fromReport />
            <ThemeToggle />
            <Link href="/dashboard" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "btn-quiet h-8 px-3 text-[12.5px]")}>
              <ArrowLeft data-icon="inline-start" /> Dashboard
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-10 md:px-6">
        <div className="flex items-center gap-2.5 text-[12.5px] text-[var(--text-3)]">
          <ScenarioIcon id={session.scenarioId} className="size-6 rounded-md [&_svg]:size-3.5" />
          <span className="font-medium text-[var(--text-2)]">{scenario?.title ?? session.scenarioId}</span>
          {session.targetRole && (
            <>
              <span className="text-[var(--text-4)]">·</span>
              <span>{session.targetRole}</span>
            </>
          )}
          <span className="hidden text-[var(--text-4)] sm:inline">·</span>
          <span className="hidden sm:inline">{date}</span>
        </div>
        {session.focus && (
          <p className="mt-3 inline-flex max-w-full items-start gap-2 rounded-lg border border-ink/[0.08] bg-ink/[0.03] px-3 py-2 text-[13px] text-[var(--text-2)]">
            <span className="shrink-0 font-medium text-[#c2410c] dark:text-[#fdba74]">Drill focus</span>
            <span>{session.focus}</span>
          </p>
        )}

        {session.status !== "completed" || !session.report ? (
          <>
            <h1 className="display text-gradient mt-4 text-[40px] sm:text-[48px]">Your feedback</h1>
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
            transcript={transcript}
            hintsUsed={session.hintsUsed ?? 0}
            placement={scenario?.kind === "placement"}
          />
        )}

        {session.report && (
          <Card className="panel-glow mt-6 flex-row flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <p className="text-[15px] font-semibold">Ready for another round?</p>
              <p className="mt-1 text-[13px] text-[var(--text-3)]">The best way to lock in today&apos;s fixes is to use them again while they&apos;re fresh.</p>
            </div>
            <div className="flex gap-2">
              <Link href="/dashboard" className={cn(buttonVariants({ variant: "ghost" }), "btn-quiet")}>Back to overview</Link>
              <Link href="/dashboard/practice" className={cn(buttonVariants(), "btn-brand")}>
                <RotateCcw data-icon="inline-start" /> Practise again
              </Link>
            </div>
          </Card>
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

const CEFR_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

function PlacementResult({ language }: { language: LanguageFeedback | null | undefined }) {
  if (language?.status !== "ready") {
    return (
      <Card className="panel-glow mt-6 gap-2 p-6">
        <p className="flex items-center gap-2 text-[12.5px] font-medium text-brand-text"><Gauge className="size-4" /> Level check</p>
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
          <p className="flex items-center gap-2 text-[12.5px] font-medium text-brand-text"><Gauge className="size-4" /> Your English level</p>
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
            <p className={cn("mt-2 text-[11.5px]", i === idx ? "font-medium text-foreground" : "text-[var(--text-4)]")}>{l}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

const tone = (n: number) => (n >= 80 ? "text-emerald-600 dark:text-emerald-400" : n >= 60 ? "text-amber-600 dark:text-amber-300" : "text-[#eb5757]");
const fmt = (sec: number) => (sec < 60 ? `${Math.round(sec)}s` : `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`);

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

function headline(overall: number) {
  if (overall >= 85) return "Excellent call.";
  if (overall >= 70) return "Strong call.";
  if (overall >= 55) return "Good effort.";
  return "A solid start.";
}

function ReportView({
  sessionId,
  report,
  transcript,
  hintsUsed,
  placement,
}: {
  sessionId: string;
  report: Report;
  transcript: TranscriptSegment[];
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

  const scored = skillRows.filter((r) => typeof scores[r.key] === "number").sort((a, b) => (scores[b.key] as number) - (scores[a.key] as number));
  const strongest = scored[0] ?? null;
  const weakest = scored.length > 1 ? scored.at(-1)! : null;
  const sameScore = strongest && weakest && scores[strongest.key] === scores[weakest.key];

  const notReady = (what: string) => (
    <p className="rounded-xl border border-dashed border-ink/10 p-6 text-center text-[13px] text-[var(--text-3)]">
      {lang?.status === "pending" ? `${what} will appear when your coach finishes checking your English.` : `${what} needs the English check above.`}
    </p>
  );

  const stats = [
    { label: "Words per minute", value: m.wordsPerMinute, note: m.wordsPerMinute < 120 ? "A bit slow" : m.wordsPerMinute > 160 ? "A bit fast" : "In range" },
    { label: "Speaking time", value: fmt(m.speakingTimeSec) },
    { label: "Filler words", value: m.fillers.total },
    { label: "Long pauses", value: m.pauses.longPauses },
    { label: "Hedges", value: m.hedges.total },
    { label: "Avg. reply delay", value: m.pauses.avgResponseDelaySec === null ? "–" : `${m.pauses.avgResponseDelaySec}s` },
  ];

  return (
    <>
      <section className="mt-5 grid items-center gap-8 md:grid-cols-[1fr_auto]">
        <div>
          <p className="eyebrow">Call report</p>
          <h1 className="display text-gradient mt-3 text-[40px] sm:text-[52px]">{headline(scores.overall)}</h1>
          {strongest && weakest && !sameScore && (
            <p className="title mt-3 max-w-xl text-[20px] text-[var(--text-3)] sm:text-[24px]">
              Your <span className="text-foreground">{strongest.label.toLowerCase()}</span> stood out. Work on{" "}
              <span className="text-foreground">{weakest.label.toLowerCase()}</span> next.
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {ready && <span className="chip border-[#7170ff]/40 bg-[#7170ff]/10 text-brand-text-2">{ready.level} · {CEFR[ready.level]}</span>}
            <span className="chip">{fmt(m.speakingTimeSec)} speaking</span>
            {hintsUsed > 0 && (
              <span className="chip"><LifeBuoy className="size-3" /> {hintsUsed} hint{hintsUsed === 1 ? "" : "s"} used</span>
            )}
          </div>
        </div>
        <div className="relative flex justify-center md:justify-end">
          <div aria-hidden className="absolute inset-0 -z-10 m-auto size-40 rounded-full bg-[#7170ff]/25 blur-3xl" />
          <ScoreRing value={scores.overall} size={184} label="overall score" />
        </div>
      </section>

      <Card className="mt-8 grid grid-cols-2 gap-0 p-0 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s, i) => (
          <div key={s.label} className={cn("border-ink/[0.06] p-4", i > 0 && "border-l", i % 2 === 0 && "max-sm:border-l-0", i >= 2 && "max-sm:border-t", i % 3 === 0 && "sm:max-lg:border-l-0", i >= 3 && "sm:max-lg:border-t")}>
            <p className="text-[11.5px] text-[var(--text-4)]">{s.label}</p>
            <p className="mt-1.5 text-[22px] leading-none font-semibold tracking-[-0.03em] tabular-nums">{s.value}</p>
            {s.note && <p className={cn("mt-1.5 text-[11px]", s.note === "In range" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-300")}>{s.note}</p>}
          </div>
        ))}
      </Card>

      {placement && <PlacementResult language={report.language} />}
      {report.technical && <SolutionCard result={report.technical} />}
      <CallReplay key={lang?.status ?? "none"} sessionId={sessionId} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Card className="gap-5 p-6">
          <div>
            <h2 className="text-[14px] font-semibold">Skill breakdown</h2>
            <p className="mt-1 text-[12.5px] text-[var(--text-3)]">Each skill out of 100. Green is strong, amber is close, red needs work.</p>
          </div>
          <div className="space-y-4">
            {skillRows.map(({ key, label, hint, language }) => {
              const v = scores[key];
              const tag = key === strongest?.key && !sameScore ? "Strongest" : key === weakest?.key && !sameScore ? "Focus" : null;
              return (
                <div key={key} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-4">
                  <div>
                    <p className="flex items-center gap-1.5 text-[13px] font-medium">
                      {label}
                      {tag && (
                        <span className={cn("rounded px-1 py-px text-[9.5px] font-semibold tracking-wide uppercase", tag === "Focus" ? "bg-[#eb5757]/15 text-danger-text" : "bg-emerald-400/15 text-emerald-600 dark:text-emerald-300")}>{tag}</span>
                      )}
                    </p>
                    <p className="text-[11.5px] text-[var(--text-4)]">{(language && v === null && languageHint) || hint}</p>
                  </div>
                  <div className={cn("bar-track", v === null && "opacity-40")} role="img" aria-label={`${label} ${v ?? "no score"} out of 100`}>
                    <div className={cn("bar-fill", v === null ? "" : v >= 80 ? "bar-good" : v >= 60 ? "bar-mid" : "bar-low")} style={{ width: `${v ?? 0}%` }} />
                  </div>
                  <span className={cn("text-right text-[14px] font-semibold tabular-nums", v === null ? "text-[var(--text-4)]" : tone(v))}>{v ?? "–"}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          {ready && (
            <Card className="panel-glow gap-3 p-6">
              <div className="flex items-center gap-3">
                <VoiceOrb size={30} rings={false} />
                <div>
                  <p className="text-[14px] font-semibold">Your coach says</p>
                  <p className="text-[11.5px] text-[var(--text-4)]">Summary of this call</p>
                </div>
              </div>
              <p dir="auto" className="text-[14px] leading-relaxed text-[var(--text-2)]">{ready.summary}</p>
              <div className="rounded-xl bg-ink/[0.03] p-3.5 ring-1 ring-ink/[0.06]">
                <p className="text-[11px] font-semibold tracking-[0.08em] text-[var(--text-4)] uppercase">Structure tip</p>
                <p dir="auto" className="mt-1 text-[13px] leading-relaxed text-[var(--text-2)]">{ready.structureFeedback}</p>
              </div>
            </Card>
          )}
          <Card className="flex-1 gap-4 p-6">
            <h2 className="flex items-center gap-2 text-[14px] font-semibold">
              <Lightbulb className="size-4 text-brand-text" /> Practise next
            </h2>
            <ol className="flex flex-col gap-3.5 text-[13.5px] leading-relaxed text-[var(--text-2)]">
              {report.practiseNext.map((tip, i) => (
                <li key={tip} className="flex gap-3">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#7170ff]/40 to-[#7170ff]/15 text-[10.5px] font-semibold text-brand-text-3 ring-1 ring-[#7170ff]/40">{i + 1}</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <section className="mt-6">
        {lang?.status === "pending" && <LanguagePending sessionId={sessionId} startedAt={lang.startedAt} />}
        {lang?.status === "failed" && <RetryAnalysis sessionId={sessionId} message="The English check didn't finish." />}
        {lang?.status === "skipped" && <p className="rounded-xl border border-dashed border-ink/10 p-5 text-[13px] text-[var(--text-3)]">{lang.reason}</p>}
        {lang === undefined && <RetryAnalysis sessionId={sessionId} message="This call was scored before grammar feedback existed." />}
      </section>

      <Card className="mt-6 gap-0 p-0">
        <Tabs defaultValue="fixes">
          <div className="flex flex-col gap-4 border-b border-ink/[0.06] p-6 pb-5">
            <div>
              <h2 className="text-[14px] font-semibold">Learn from this call</h2>
              <p className="mt-1 text-[12.5px] text-[var(--text-3)]">Fix your mistakes, hear better answers and practise them out loud.</p>
            </div>
            <div className="-mx-1 overflow-x-auto px-1">
              <TabsList className="seg-list">
                <TabsTrigger value="fixes">Grammar fixes{ready && <Count n={ready.corrections.length} />}</TabsTrigger>
                <TabsTrigger value="better">Say it better{ready && <Count n={ready.betterAnswers.length} />}</TabsTrigger>
                <TabsTrigger value="pronunciation">Pronunciation{pronunciation && <Count n={pronunciation.length} />}</TabsTrigger>
                <TabsTrigger value="words">Word upgrades{ready && <Count n={ready.wordUpgrades.length} />}</TabsTrigger>
                <TabsTrigger value="transcript">Transcript</TabsTrigger>
              </TabsList>
            </div>
          </div>
          <div className="p-6">
            <TabsContent value="fixes">{ready ? <GrammarFixes corrections={ready.corrections} /> : notReady("Grammar fixes")}</TabsContent>
            <TabsContent value="better">{ready ? <BetterAnswers answers={ready.betterAnswers} /> : notReady("Better answers")}</TabsContent>
            <TabsContent value="pronunciation">
              {pronunciation ? (
                <Pronunciation items={pronunciation} />
              ) : (
                <p className="rounded-xl border border-dashed border-ink/10 p-6 text-center text-[13px] text-[var(--text-3)]">
                  Pronunciation feedback is available for calls made from now on.
                </p>
              )}
            </TabsContent>
            <TabsContent value="words">{ready ? <WordUpgrades upgrades={ready.wordUpgrades} /> : notReady("Word upgrades")}</TabsContent>
            <TabsContent value="transcript" className="space-y-4">
              {transcript.map((t, i) =>
                t.speaker === "user" ? (
                  <div key={i} className="flex flex-col items-end gap-1">
                    <span className="text-[11px] tabular-nums text-[var(--text-4)]">You · {clock(t.start)}</span>
                    <p className="max-w-[80%] rounded-2xl rounded-tr-md bg-gradient-to-b from-[#7170ff]/25 to-[#7170ff]/10 px-3.5 py-2 text-[13.5px] leading-relaxed ring-1 ring-[#7170ff]/25">{t.text}</p>
                  </div>
                ) : (
                  <div key={i} className="flex items-start gap-2.5">
                    <VoiceOrb size={22} rings={false} className="mt-5 shrink-0" />
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] tabular-nums text-[var(--text-4)]">Coach · {clock(t.start)}</span>
                      <p className="max-w-[80%] rounded-2xl rounded-tl-md bg-ink/[0.045] px-3.5 py-2 text-[13.5px] leading-relaxed text-[var(--text-2)] ring-1 ring-ink/[0.07]">{t.text}</p>
                    </div>
                  </div>
                ),
              )}
            </TabsContent>
          </div>
        </Tabs>
      </Card>

      {(fillers.length > 0 || hedges.length > 0) && (
        <Card className="mt-6 gap-4 p-6">
          <div>
            <h2 className="text-[14px] font-semibold">Words to watch</h2>
            <p className="mt-1 text-[12.5px] text-[var(--text-3)]">Fillers fill silence; hedges make you sound unsure. Try pausing instead.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {fillers.map(([w, n]) => (
              <span key={w} className="chip text-[12.5px]">&ldquo;{w}&rdquo; <span className="rounded-full bg-amber-300/15 px-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300 tabular-nums">×{n}</span></span>
            ))}
            {hedges.map(([w, n]) => (
              <span key={w} className="chip text-[12.5px]">&ldquo;{w}&rdquo; <span className="rounded-full bg-[#7170ff]/20 px-1.5 text-[11px] font-semibold text-brand-text-2 tabular-nums">×{n} hedge</span></span>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

function Count({ n }: { n: number }) {
  return <span className="ml-1 rounded-full bg-ink/[0.07] px-1.5 text-[10.5px] tabular-nums text-[var(--text-3)]">{n}</span>;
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
          <p className="mt-1 text-[12.5px] text-[var(--text-3)]">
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
      {fatalError && <p className="text-[12.5px] text-danger-text">{fatalError}</p>}
      <pre className="max-h-[360px] overflow-auto rounded-lg border border-ink/[0.06] bg-ink/[0.03] p-4 font-mono text-[12.5px] leading-relaxed">
        <code>{result.code}</code>
      </pre>
    </Card>
  );
}
