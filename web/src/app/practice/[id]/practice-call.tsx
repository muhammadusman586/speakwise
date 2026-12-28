"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import {
  BarVisualizer,
  LiveKitRoom,
  RoomAudioRenderer,
  StartAudio,
  useConnectionState,
  useLocalParticipant,
  useRoomContext,
  useTranscriptions,
  useVoiceAssistant,
} from "@livekit/components-react";
import { ConnectionState, type TextStreamReader } from "livekit-client";
import { ArrowLeft, Clock, Flame, Headphones, Target, LifeBuoy, Lightbulb, Loader2, Mic, MicOff, PhoneOff, Volume2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Logo } from "@/components/landing/logo";
import { VoiceOrb } from "@/components/app/voice-orb";
import { ScenarioIcon } from "@/app/dashboard/scenario-icon";
import { api, apiBlob, type CodeSnapshot, type Hint, type Problem, type Scenario, type TranscriptSegment } from "@/lib/api";
import { splitRecording } from "@/lib/recording-parts";
import { uploadParts } from "@/lib/upload-parts";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { TOPIC_END, sendCoachEvent, useCoachHintRequests, useIgnoreStreamAbortOnLeave } from "./coach-bridge";
import { CodingPanel, type CodingPanelHandle } from "./coding-panel";
import { useCallRecorder } from "./call-recorder";
import { watchCallLoss } from "./call-loss";
import { callStartError } from "./call-errors";

export type CodingSetup = { problem: Problem; saved: CodeSnapshot | null };

type Conn = { serverUrl: string; token: string; transcript: TranscriptSegment[] };

export function PracticeCall({
  goalLabel,
  firstCall = false,
  resume,
  sessionId,
  scenario,
  targetRole,
  focus,
  coding,
}: {
  goalLabel?: string;
  firstCall?: boolean;
  resume: boolean;
  sessionId: string;
  scenario: Scenario;
  targetRole: string;
  focus: string | null;
  coding?: CodingSetup;
}) {
  const { getToken } = useAuth();
  useIgnoreStreamAbortOnLeave();
  const router = useRouter();
  const [conn, setConn] = useState<Conn | null>(null);
  const [returning, setReturning] = useState(resume);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobTitle, setJobTitle] = useState(targetRole);
  const ended = useRef(false);
  /** Saves the call recording; set by the call view. */
  const beforeLeave = useRef<(() => Promise<void>) | null>(null);

  const connected = useRef(false);
  const disconnected = useCallback(() => {
    if (ended.current) return;
    setConn(null);
    setJoining(false);
    setError(connected.current
      ? "Connection lost. Check your connection and try again."
      : "Could not connect to the call. Check your connection and try again.");
    router.refresh();
  }, [router]);
  const roomError = useCallback((e: Error) => {
    if (!connected.current) disconnected();
    else if (!ended.current) setError(e.message);
  }, [disconnected]);

  async function join() {
    setJoining(true);
    connected.current = false;
    setError(null);
    try {
      // Ask for the microphone first so the browser prompt appears before the AI starts talking.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      const res = await api<Conn>(`/api/sessions/${sessionId}/token`, { method: "POST", token: await getToken(), body: scenario.id === "job-interview" ? { jobTitle } : {} });
      setConn(res);
    } catch (e) {
      console.warn("Could not start the call", e);
      setError(callStartError(e));
      router.refresh();
      setJoining(false);
    }
  }

  const finish = useCallback(async (leave?: () => Promise<void>) => {
    if (ended.current) return;
    ended.current = true;
    setJoining(true);
    try {
      await api(`/api/sessions/${sessionId}/end`, { method: "POST", token: await getToken() });
    } catch {
      if (!leave) {
        ended.current = false;
        setJoining(false);
        setError("Could not end the call. Check your connection and try again.");
        return;
      }
    }
    await leave?.().catch(() => undefined);
    await beforeLeave.current?.().catch(() => undefined);
    router.replace(`/sessions/${sessionId}`);
  }, [getToken, router, sessionId]);

  return (
    <div className="relative isolate flex min-h-dvh flex-col lg:h-dvh">
      <div aria-hidden className="hero-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px]" />
      <header className="relative z-10 border-b border-ink/[0.06] bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 md:px-6">
          <Logo />
          <div className="hidden items-center gap-2.5 sm:flex">
            <ScenarioIcon id={scenario.id} className="size-6 rounded-md [&_svg]:size-3.5" />
            <span className="text-[13px] font-medium">{goalLabel ?? scenario.title}</span>
            {jobTitle.trim() && (
              <>
                <span className="text-[13px] text-[var(--text-4)]">·</span>
                <span className="max-w-64 truncate text-[13px] text-[var(--text-3)]">{jobTitle}</span>
              </>
            )}
          </div>
          {!conn ? (
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Link href="/dashboard" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "btn-quiet h-8 px-3 text-[13px]")}>
                <ArrowLeft data-icon="inline-start" /> Dashboard
              </Link>
            </div>
          ) : (
            <span className="w-[106px]" />
          )}
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col p-4 md:p-6">
        {!conn ? (
          <Lobby goalLabel={returning ? undefined : goalLabel} firstCall={firstCall} resume={returning} onEnd={() => void finish()} scenario={scenario} jobTitle={jobTitle} onJobTitle={setJobTitle} focus={focus} joining={joining} error={error} onJoin={join} />
        ) : (
          <LiveKitRoom
            serverUrl={conn.serverUrl}
            token={conn.token}
            connect
            audio
            video={false}
            onConnected={() => { connected.current = true; setReturning(true); }}
            onDisconnected={disconnected}
            onError={roomError}
            className="flex min-h-0 flex-1 flex-col"
          >
            <CallHeading title={goalLabel ?? scenario.title} />
            <CallView history={conn.transcript} onLost={disconnected} sessionId={sessionId} scenario={scenario} coding={coding} onEnd={finish} beforeLeaveRef={beforeLeave} />
            <RoomAudioRenderer />
            <StartAudio label="Tap to turn on sound" className={cn(buttonVariants({ size: "lg" }), "btn-brand fixed bottom-8 left-1/2 z-50 -translate-x-1/2")} />
            {error && <p role="alert" className="mt-4 text-center text-sm text-danger-text">{error}</p>}
          </LiveKitRoom>
        )}
      </main>
    </div>
  );
}

function CallHeading({ title }: { title: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return <h1 ref={ref} tabIndex={-1} className="sr-only">{title}</h1>;
}

function Lobby({
  goalLabel,
  firstCall,
  resume,
  onEnd,
  scenario,
  jobTitle,
  onJobTitle,
  focus,
  joining,
  error,
  onJoin,
}: {
  scenario: Scenario;
  jobTitle: string;
  onJobTitle: (value: string) => void;
  focus: string | null;
  goalLabel?: string;
  firstCall: boolean;
  resume: boolean;
  onEnd: () => void;
  joining: boolean;
  error: string | null;
  onJoin: () => void;
}) {
  const placement = scenario.kind === "placement";
  const tips = scenario.kind === "drill"
    ? [
        { icon: Target, title: "Today's focus", text: focus ?? "Answer in three parts: your point, one example, and the result." },
        { icon: Clock, title: "Exactly 3 minutes", text: "Short questions. The call ends on its own and your report opens." },
        { icon: Flame, title: "Keeps your streak going", text: "One drill a day is enough." },
      ]
    : scenario.id === "tech-interview"
    ? [
        { icon: Clock, title: `About ${scenario.defaultDurationMin} minutes`, text: "One JavaScript problem, with tests you can run." },
        { icon: Mic, title: "Think out loud", text: "Explain your approach before and while you code. That is what gets scored." },
        { icon: LifeBuoy, title: "The interviewer can see your code", text: "Ask for a hint any time. You will get a nudge, never the answer." },
      ]
    : placement
    ? [
        { icon: Clock, title: `About ${scenario.defaultDurationMin} minutes`, text: "Six questions that get a little harder each time." },
        { icon: Mic, title: "Say as much as you can", text: "Answer in full sentences. There are no wrong answers." },
        { icon: Headphones, title: "Use headphones", text: "A quiet room gives the most accurate level." },
      ]
    : [
        { icon: Clock, title: `About ${scenario.defaultDurationMin} minutes`, text: "You can end the call at any time." },
        { icon: Headphones, title: "Use headphones", text: "A quiet room gives the most accurate feedback." },
        { icon: LifeBuoy, title: "Stuck? Ask for a hint", text: "Press “I'm stuck” and the coach gives you a way to start." },
      ];

  return (
    <div className="mx-auto grid w-full max-w-[1120px] flex-1 items-center gap-6 py-6 max-lg:content-center lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      <div className="animate-rise order-2 lg:order-1">
        <span className="chip">
          <ScenarioIcon id={scenario.id} className="size-4 rounded-[4px] [&_svg]:size-2.5" /> {scenario.aiRole}
        </span>
        <h1 className="display text-gradient mt-5 text-[40px] sm:text-[52px]">{goalLabel ?? scenario.title}</h1>
        {goalLabel && <p className="mt-5 text-[13px] font-medium text-[var(--text-3)]">First question</p>}
        <p className={cn("max-w-lg text-[15px] leading-relaxed text-[var(--text-2)]", goalLabel ? "mt-1" : "mt-4")}>{resume ? "Your coach waits up to 90 seconds after a disconnect. Resume with your saved conversation or end the call for a report." : goalLabel ? scenario.openingLine : scenario.description}</p>

        {!goalLabel && !resume && !firstCall && <p className="mt-3 max-w-lg text-[13px] text-[var(--text-3)]"><span className="font-medium text-foreground">{tips[0].title}</span> · {tips[0].text}</p>}
        {!goalLabel && !resume && firstCall && <ul className="mt-8 grid max-w-lg gap-2">
          {tips.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3.5 rounded-xl border border-ink/[0.06] bg-ink/[0.02] p-3.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink/[0.05] ring-1 ring-ink/10">
                <Icon className="size-4 text-[var(--text-2)]" />
              </span>
              <span>
                <span className="block text-[13.5px] font-medium">{title}</span>
                <span className="block text-[13px] text-[var(--text-3)]">{text}</span>
              </span>
            </li>
          ))}
        </ul>}

        {scenario.id === "job-interview" && !resume && (
          <label className="mt-6 block max-w-xs text-[13px] font-medium">
            Job title <span className="font-normal text-[var(--text-3)]">(optional)</span>
            <Input
              name="jobTitle"
              autoComplete="organization-title"
              maxLength={80}
              placeholder="Teacher, accountant…"
              value={jobTitle}
              disabled={joining}
              onChange={(e) => onJobTitle(e.target.value)}
              className="mt-2 h-11 text-[16px] font-normal placeholder:text-[var(--text-3)] md:text-[14px]"
            />
          </label>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-4 max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-md:-mx-4 md:max-lg:-mx-6 max-lg:border-t max-lg:border-ink/[0.06] max-lg:bg-background/80 max-md:px-4 md:max-lg:px-6 max-lg:py-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:backdrop-blur-xl">
          <Button size="lg" onClick={onJoin} disabled={joining} className="btn-brand h-11 px-6 text-[14px]">
            {joining ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Mic data-icon="inline-start" />}
            {joining ? "Connecting…" : resume ? "Resume call" : error ? "Retry" : "Start the call"}
          </Button>
          {scenario.id === "tech-interview" && !resume && !joining && (
            <Link href="/mentor" className="hidden text-sm font-medium text-brand-text hover:underline lg:inline-flex">Practise with Kai first</Link>
          )}
          {goalLabel && !joining && (
            <Link href="/dashboard" className={buttonVariants({ variant: "ghost" })}>Change goal</Link>
          )}
          {resume && <Button variant="outline" disabled={joining} onClick={onEnd}>End call</Button>}
          <p className="text-[13px] text-[var(--text-4)] max-sm:hidden">Your browser will ask to use the microphone.</p>
          <p className="text-[13px] text-[var(--text-3)]">This call is recorded. You can delete it from History.</p>
        </div>
        {error && <p role="alert" className="mt-4 max-w-lg rounded-lg border border-[#eb5757]/30 bg-[#eb5757]/10 px-3 py-2 text-[13px] text-danger-text">{error}</p>}
      </div>

      <div className="animate-rise order-1 flex flex-col items-center [animation-delay:120ms] lg:order-2">
        <VoiceOrb size={72} className="lg:hidden" />
        <VoiceOrb size={220} className="max-lg:hidden" />
        <p className="mt-2 lg:mt-6 text-[13px] text-[var(--text-3)]">
          <span className="text-foreground">{scenario.aiRole}</span> {resume ? "· Call interrupted" : "is ready when you are"}
        </p>
      </div>
    </div>
  );
}

const stateLabel: Record<string, string> = {
  disconnected: "Joining the call…",
  connecting: "Connecting…",
  initializing: "Getting ready…",
  idle: "Getting ready…",
  listening: "Listening",
  thinking: "Thinking…",
  speaking: "Speaking",
};

function useElapsed(running: boolean, initial: number) {
  const [sec, setSec] = useState(initial);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return [sec, setSec] as const;
}

const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

type HintState = { question: string; hint: Hint; hintsLeft: number; fromCoach: boolean };

function useHint(sessionId: string, question: string | null, said: string, onShown: (starter: string) => void) {
  const { getToken } = useAuth();
  const [state, setState] = useState<HintState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Gets a hint for the current question. `fromCoach` when the coach noticed a long pause. */
  async function ask(fromCoach = false): Promise<string | null> {
    if (!question || loading) return null;
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ hint: Hint; hintsLeft: number }>(`/api/sessions/${sessionId}/hint`, {
        method: "POST",
        token: await getToken(),
        body: { question, said: said || undefined, fromCoach },
      });
      setState({ question, ...res, fromCoach });
      if (!fromCoach) onShown(res.hint.starter);
      return res.hint.starter;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not get a hint");
      return null;
    } finally {
      setLoading(false);
    }
  }

  return { current: state && state.question === question ? state : null, loading, error, ask, dismiss: () => setState(null) };
}

/** Longest we hold the learner on the call page while the recording uploads. */
const UPLOAD_TIMEOUT_MS = 15_000;

function CallView({
  history,
  onLost,
  sessionId,
  scenario,
  coding,
  onEnd,
  beforeLeaveRef,
}: {
  sessionId: string;
  scenario: Scenario;
  coding?: CodingSetup;
  history: TranscriptSegment[];
  onLost: () => void;
  onEnd: (leave: () => Promise<void>) => Promise<void>;
  beforeLeaveRef: React.RefObject<(() => Promise<void>) | null>;
}) {
  const codingRef = useRef<CodingPanelHandle>(null);
  const room = useRoomContext();
  const { getToken } = useAuth();
  const connection = useConnectionState();
  const { state, audioTrack, agent } = useVoiceAssistant();
  const live = connection === ConnectionState.Connected && !!agent;
  const [elapsed, setElapsed] = useElapsed(live, Math.floor(history.at(-1)?.end ?? 0));
  const recorder = useCallRecorder(room, setElapsed);
  const [ending, setEnding] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const wasLive = useRef(false);
  useEffect(() => {
    if (live) void sendCoachEvent(room, { type: "clock" });
    if (!ending) return watchCallLoss(wasLive, live, onLost);
  }, [ending, live, onLost, room]);
  useEffect(() => {
    beforeLeaveRef.current = async () => {
      const rec = await recorder.current?.stop();
      if (!rec) return;
      const parts = splitRecording(rec.blob);
      const upload = uploadParts(parts, async (part, body, signal) => {
        const query = `offsetSec=${rec.offsetSec}&durationSec=${rec.durationSec}&part=${part}&parts=${parts.length}`;
        await apiBlob(`/api/sessions/${sessionId}/recording?${query}`, { method: "PUT", token: await getToken(), body, signal });
      });
      await Promise.race([upload, new Promise((r) => setTimeout(r, UPLOAD_TIMEOUT_MS))]);
    };
    return () => {
      beforeLeaveRef.current = null;
    };
  }, [beforeLeaveRef, recorder, getToken, sessionId]);
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const transcriptions = useTranscriptions();
  const scrollRef = useRef<HTMLDivElement>(null);
  const callRef = useRef<HTMLElement>(null);

  const lines = useMemo(
    () => [
      ...history.map((t, i) => ({ id: `saved-${i}`, you: t.speaker === "user", text: t.text })),
      ...transcriptions
        .filter((t) => t.text.trim())
        .map((t) => ({
          id: t.streamInfo.id,
          you: t.participantInfo.identity === room.localParticipant.identity,
          text: t.text,
        })),
    ],
    [history, transcriptions, room.localParticipant.identity],
  );

  const lastQuestionIdx = lines.findLastIndex((l) => !l.you);
  const question = lastQuestionIdx >= 0 ? lines[lastQuestionIdx].text : null;
  const saidSince = lines.slice(lastQuestionIdx + 1).filter((l) => l.you).map((l) => l.text).join(" ");
  const canHint = scenario.kind !== "placement";
  const hint = useHint(sessionId, question, saidSince, (starter) => void sendCoachEvent(room, { type: "hint_shown", starter }));
  useCoachHintRequests(room, async () => (canHint ? hint.ask(true) : null));

  const hintOpen = !!hint.current;
  useEffect(() => {
    if (hintOpen) callRef.current?.scrollIntoView({ block: "nearest" });
  }, [hintOpen]);

  const lastText = lines.at(-1)?.text;
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, [lines.length, lastText, showTranscript]);

  // A coach departure can also be a network change. Confirm completion before leaving.
  useEffect(() => {
    if (!wasLive.current || agent || ending || connection !== ConnectionState.Connected) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const { session } = await api<{ session: { status: string } }>(`/api/sessions/${sessionId}`, { token: await getToken() });
        if (cancelled) return;
        if (session.status === "completed") return void endRef.current();
      } catch {
        // The network may still be recovering.
      }
      if (!cancelled) timer = setTimeout(check, 3000);
    }
    timer = setTimeout(check, 1500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [agent, connection, ending, getToken, sessionId]);

  // A timed drill: the coach says goodbye, then tells us to hang up.
  const endRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    endRef.current = end;
  });
  useEffect(() => {
    try {
      room.registerTextStreamHandler(TOPIC_END, (reader: TextStreamReader) => {
        void reader.readAll().then(() => endRef.current(), () => endRef.current());
      });
    } catch {
      return;
    }
    return () => room.unregisterTextStreamHandler(TOPIC_END);
  }, [room]);

  async function end() {
    if (ending) return;
    setEnding(true);
    void localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
    await onEnd(async () => {
      await codingRef.current?.saveNow().catch(() => undefined);
      await sendCoachEvent(room, { type: "end" });
      await room.disconnect();
    });
  }

  const reconnecting = connection === ConnectionState.Reconnecting || connection === ConnectionState.SignalReconnecting;
  const label = reconnecting ? "Reconnecting…" : agent ? stateLabel[state] ?? state : stateLabel.disconnected;

  const livePill = (
    <span className={cn("flex items-center gap-2 rounded-full px-2.5 py-1 text-[13px] font-medium ring-1", live ? "bg-[#eb5757]/10 text-danger-text ring-[#eb5757]/30" : "bg-ink/[0.04] text-[var(--text-3)] ring-ink/10")}>
      <span className={cn("size-1.5 rounded-full", live ? "bg-[#ff6b6b] shadow-[0_0_8px_#ff6b6b] animate-pulse" : "bg-amber-300 animate-pulse")} />
      <span role="status">{live ? "Live" : reconnecting ? "Reconnecting" : "Connecting"}</span>
      <span className="tabular-nums text-[var(--text-3)]">
        {scenario.timeLimitSec ? `${clock(Math.max(0, scenario.timeLimitSec - elapsed))} left` : clock(elapsed)}
      </span>
    </span>
  );
  const hintsLeft = canHint && hint.current ? `${hint.current.hintsLeft} hint${hint.current.hintsLeft === 1 ? "" : "s"} left` : "";
  const controls = (
    <div className={cn("flex shrink-0 items-center justify-center gap-3 border-t border-ink/[0.06] bg-deep/40 px-5 py-4 backdrop-blur", coding && "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:bg-background/90 max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]")}>
      <button
        type="button"
        onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
        aria-label={isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"}
        aria-pressed={!isMicrophoneEnabled}
        className={cn(
          "flex size-11 items-center justify-center rounded-full transition-colors",
          isMicrophoneEnabled ? "bg-ink/[0.07] text-foreground ring-1 ring-ink/10 hover:bg-ink/[0.12]" : "bg-[#eb5757]/15 text-danger-text ring-1 ring-[#eb5757]/40",
        )}
      >
        {isMicrophoneEnabled ? <Mic className="size-[18px]" /> : <MicOff className="size-[18px]" />}
      </button>
      {canHint && (
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={!question || hint.loading}
            title={question ? undefined : "Available once the coach asks a question."}
            className={cn(buttonVariants({ variant: "ghost" }), "btn-quiet h-11 px-4 text-[13px]")}
          >
            {hint.loading ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <LifeBuoy data-icon="inline-start" />}
            {hint.loading ? "Thinking…" : "I'm stuck"}
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="center" sideOffset={8} className="w-56">
            <DropdownMenuItem className="min-h-11 px-3" disabled={!live} onClick={() => void sendCoachEvent(room, { type: "repeat_slowly" })}>
              <Volume2 /> Say it more slowly
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-11 px-3" onClick={() => void hint.ask()}>
              <Lightbulb /> Help me start
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button onClick={end} disabled={ending} className="btn-danger h-11 px-5 text-[13px]">
        <PhoneOff data-icon="inline-start" /> {ending ? "Ending…" : "End call"}
      </Button>
    </div>
  );
  const status = (
    <div className="flex shrink-0 items-center gap-3">
      <div className="live-orb shrink-0" data-state={agent ? state : "connecting"}>
        <VoiceOrb size={coding ? 40 : 56} rings={false} />
      </div>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold tracking-[-0.01em]">{scenario.aiRole}</p>
        <p className="mt-0.5 flex items-center gap-2 text-[13px] text-[var(--text-3)]">
          <span className={cn("size-1.5 shrink-0 rounded-full", state === "speaking" ? "bg-brand-text" : state === "listening" ? "bg-emerald-400" : "bg-[var(--text-4)]")} />
          {!reconnecting && state === "listening" ? "Listening to you" : label}
        </p>
      </div>
      <BarVisualizer state={state} barCount={5} track={audioTrack} className="wave-bars ml-auto flex h-8 w-16 shrink-0 items-center justify-center gap-1" />
    </div>
  );
  const transcript = (
    <aside className={cn("glass flex flex-col overflow-hidden rounded-[14px] max-lg:max-h-[60vh]", coding ? "lg:min-h-[110px] lg:flex-1" : "lg:min-h-0")}>
      <div className="flex shrink-0 items-center justify-between border-b border-ink/[0.06] px-4 py-3 max-lg:hidden">
        <p className="text-[13px] font-semibold">Live transcript</p>
      </div>
      <button
        type="button"
        aria-expanded={showTranscript}
        aria-controls="call-transcript"
        onClick={() => setShowTranscript(!showTranscript)}
        className="min-h-11 shrink-0 px-4 text-[13px] font-medium lg:hidden"
      >
        {showTranscript ? "Hide transcript" : "Show transcript"}
      </button>
      <div id="call-transcript" ref={scrollRef} className={cn("min-h-0 flex-1 space-y-4 overflow-y-auto scroll-smooth p-4", !showTranscript && "max-lg:hidden")}>
        {lines.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <div className="flex h-6 items-end gap-1">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className="animate-wave w-1 rounded-full bg-ink/20" style={{ animationDelay: `${i * 0.12}s`, height: "100%" }} />
              ))}
            </div>
            <p className="text-[13px] text-[var(--text-3)]">The conversation appears here as you talk.</p>
          </div>
        ) : (
          lines.map((l) =>
            l.you ? (
              <div key={l.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-b from-[#7170ff]/30 to-[#7170ff]/15 px-3.5 py-2 text-[13.5px] leading-relaxed ring-1 ring-[#7170ff]/30">
                  <span className="sr-only">You: </span>{l.text}
                </p>
              </div>
            ) : (
              <div key={l.id} className="flex items-start gap-2.5">
                <VoiceOrb size={22} rings={false} className="mt-0.5 shrink-0" />
                <p className="max-w-[85%] rounded-2xl rounded-tl-md bg-ink/[0.045] px-3.5 py-2 text-[13.5px] leading-relaxed text-[var(--text-2)] ring-1 ring-ink/[0.07]">
                  <span className="sr-only">{scenario.aiRole}: </span>{l.text}
                </p>
              </div>
            ),
          )
        )}
      </div>
    </aside>
  );

  if (coding) {
    return (
      <div className="grid min-h-0 flex-1 gap-4 max-lg:pb-20 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[minmax(0,1fr)]">
        <CodingPanel ref={codingRef} sessionId={sessionId} problem={coding.problem} saved={coding.saved} room={room} agentReady={live} />
        <div className="flex min-h-0 flex-col gap-4 max-lg:contents">
          <section ref={callRef} className="product-frame flex max-h-[calc(100dvh-105px)] scroll-mt-4 flex-col overflow-hidden max-lg:order-first max-lg:max-h-[calc(100dvh-170px)]">
            <div className="flex shrink-0 items-center justify-between px-4 pt-3.5">
              {livePill}
              <span className="text-[13px] text-[var(--text-4)]">{hintsLeft}</span>
            </div>
            <div className="shrink-0 px-4 py-3">{status}</div>
            {(question || hint.current) && (
              <div className="min-h-0 space-y-3 overflow-y-auto px-4 pt-px pb-3">
                {question && <p data-question className="text-[17px] leading-snug font-medium wrap-anywhere">{question}</p>}
                <div role="status" className="contents">{hint.current && <HintCard data={hint.current} onClose={hint.dismiss} />}</div>
              </div>
            )}
            {hint.error && <p role="alert" className="shrink-0 px-4 pb-3 text-[13px] text-danger-text">{hint.error}</p>}
            {controls}
          </section>
          {transcript}
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-0 flex-1 grid-rows-[1fr_auto] gap-4 lg:grid-cols-[1fr_400px] lg:grid-rows-[minmax(0,1fr)]">
      <section className="product-frame relative flex max-h-[calc(100dvh-105px)] flex-col overflow-hidden max-lg:max-h-[calc(100dvh-165px)] max-lg:min-h-[min(520px,calc(100dvh-165px))]">
        <div className="flex shrink-0 items-center justify-between px-5 pt-4">
          {livePill}
          <span className="text-[13px] text-[var(--text-4)]">{hintsLeft}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-5">
          <div className="m-auto flex w-full max-w-xl flex-col gap-5">
            {status}
            {question && (
              <p data-question className={cn("leading-snug font-medium tracking-tight wrap-anywhere", question.length > 180 ? "text-[18px] sm:text-[20px]" : "text-[20px] sm:text-[24px]")}>{question}</p>
            )}
            <div role="status" className="contents">{hint.current && <HintCard data={hint.current} onClose={hint.dismiss} />}</div>
            {hint.error && <p role="alert" className="text-[13px] text-danger-text">{hint.error}</p>}
          </div>
        </div>

        {controls}
      </section>
      {transcript}
    </div>
  );
}

function HintCard({ data, onClose }: { data: HintState; onClose: () => void }) {
  const { hint } = data;
  return (
    <div className="animate-rise w-full max-w-xl rounded-2xl p-4 ring-1 ring-[#7170ff]/30 [background:radial-gradient(ellipse_60%_100%_at_0%_0%,#7170ff26,transparent_70%),#ffffff05]">
      <div className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-[13px] font-semibold tracking-[0.08em] text-brand-text uppercase">
          <Lightbulb className="size-3.5" /> {data.fromCoach ? "No rush. Try starting with" : "Try starting with"}
        </p>
        <button type="button" onClick={onClose} aria-label="Hide hint" className="-m-1 rounded-md p-1 text-[var(--text-4)] hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>
      <p className="mt-2 text-[17px] leading-snug font-medium">&ldquo;{hint.starter}&rdquo;</p>
      {hint.phrases.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {hint.phrases.slice(0, 3).map((p) => (
            <span key={p} className="chip">{p}</span>
          ))}
        </div>
      )}
      <details className="mt-3 text-[13px] text-[var(--text-2)]">
        <summary className="w-fit cursor-pointer font-medium text-brand-text">More</summary>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          {hint.ideas.map((i) => <li key={i}>{i}</li>)}
          {hint.phrases.slice(3).map((p) => <li key={p}>{p}</li>)}
        </ul>
        <p dir="auto" className="mt-2">{hint.tip}</p>
      </details>
    </div>
  );
}
