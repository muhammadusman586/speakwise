"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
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
import { ConnectionState } from "livekit-client";
import { ArrowLeft, Check, Code2, Footprints, Loader2, Mic, MicOff, PhoneOff, Sparkles, Target } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Logo } from "@/components/landing/logo";
import { VoiceOrb } from "@/components/app/voice-orb";
import { ThemeToggle } from "@/components/theme-toggle";
import { HELP_LABEL, api, type MentorProgress, type Problem, type TestRun } from "@/lib/api";
import { runTests } from "@/lib/code-runner";
import { cn } from "@/lib/utils";
import {
  RPC_HIGHLIGHT_LINE,
  RPC_OPEN_PROBLEM,
  RPC_RUN_TESTS,
  RPC_SUGGEST_LINE,
  TOPIC_EDITOR,
  sendCoachEvent,
  useIgnoreStreamAbortOnLeave,
} from "@/app/practice/[id]/coach-bridge";
import { MentorEditor, type MentorEditorHandle } from "./mentor-editor";
import { upNext } from "@/lib/mentor-next";
import { dropLegacyMentorStorage, mentorStorageKey } from "@/lib/mentor-storage";

type Conn = { serverUrl: string; token: string };
type Saved = { problemId?: string; code: Record<string, string>; solved: string[] };

const noop = () => () => {};

function loadSaved(key: string): Saved {
  try {
    dropLegacyMentorStorage();
    const raw = JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<Saved>;
    return { problemId: raw.problemId, code: raw.code ?? {}, solved: raw.solved ?? [] };
  } catch {
    return { code: {}, solved: [] };
  }
}

export function MentorWorkspace({ problems, initialProgress }: { problems: Problem[]; initialProgress: MentorProgress | null }) {
  const { getToken, userId } = useAuth();
  const storageKey = userId ? mentorStorageKey(userId) : null;
  const [conn, setConn] = useState<Conn | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(initialProgress);
  useIgnoreStreamAbortOnLeave();
  // Saved work lives in localStorage, so the workspace renders in the browser only.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [problemId, setProblemId] = useState(() => {
    const saved = typeof window === "undefined" || !storageKey ? undefined : loadSaved(storageKey).problemId;
    return problems.some((p) => p.id === saved) ? saved! : problems[0]!.id;
  });

  // The mentor saves each attempt as the call closes, so look again shortly after leaving.
  async function refreshProgress() {
    await new Promise((r) => setTimeout(r, 2500));
    try {
      setProgress((await api<{ progress: MentorProgress }>("/api/mentor/progress", { token: await getToken() })).progress);
    } catch {
      // Keep what we have.
    }
  }

  async function join() {
    setJoining(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setConn(await api<Conn>("/api/mentor/token", { method: "POST", token: await getToken(), body: { problemId } }));
    } catch (e) {
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      setError(denied ? "Microphone access was blocked. Allow it in your browser's address bar and try again." : e instanceof Error ? e.message : "Could not start the session");
    } finally {
      setJoining(false);
    }
  }

  return (
    <LiveKitRoom
      serverUrl={conn?.serverUrl}
      token={conn?.token}
      connect={!!conn}
      audio={!!conn}
      video={false}
      onDisconnected={() => {
        setConn(null);
        void refreshProgress();
      }}
      onError={(e) => setError(e.message)}
      className="relative isolate flex min-h-dvh flex-col lg:h-dvh"
    >
      <div aria-hidden className="hero-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px]" />
      <header className="relative z-10 border-b border-ink/[0.06] bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-4 px-4 md:px-6">
          <Logo />
          <div className="hidden items-center gap-2.5 sm:flex">
            <span className="flex size-6 items-center justify-center rounded-md bg-ink/[0.05] ring-1 ring-ink/10">
              <Code2 className="size-3.5 text-[#4d7c0f] dark:text-[#a3e635]" />
            </span>
            <span className="text-[13px] font-medium">Code mentor</span>
            <span className="text-[13px] text-[var(--text-4)]">·</span>
            <span className="text-[13px] text-[var(--text-3)]">Practise problems with a voice mentor</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/dashboard" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "btn-quiet h-8 px-3 text-[13px]")}>
              <ArrowLeft data-icon="inline-start" /> Dashboard
            </Link>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col p-4 md:p-6">
        <h1 className="sr-only">Code mentor</h1>
        {mounted && storageKey ? (
          <Workspace storageKey={storageKey} problems={problems} progress={progress} problemId={problemId} setProblemId={setProblemId} connected={!!conn} joining={joining} error={error} onJoin={join} />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="size-5 animate-spin text-[var(--text-3)]" />
          </div>
        )}
      </main>
      <RoomAudioRenderer />
      {conn && <StartAudio label="Tap to turn on sound" className={cn(buttonVariants({ size: "lg" }), "btn-brand fixed bottom-8 left-1/2 z-50 -translate-x-1/2")} />}
    </LiveKitRoom>
  );
}

type WorkspaceProps = {
  storageKey: string;
  problems: Problem[];
  progress: MentorProgress | null;
  problemId: string;
  setProblemId: (id: string) => void;
  connected: boolean;
  joining: boolean;
  error: string | null;
  onJoin: () => void;
};

function Workspace({ storageKey, problems, progress, problemId, setProblemId, connected, joining, error, onJoin }: WorkspaceProps) {
  const room = useRoomContext();
  const { agent } = useVoiceAssistant();
  const live = connected && !!agent;
  const editorRef = useRef<MentorEditorHandle>(null);
  const [initial] = useState(() => loadSaved(storageKey));
  const [codes, setCodes] = useState<Record<string, string>>(initial.code);
  const [solved, setSolved] = useState<string[]>(initial.solved);
  const [runs, setRuns] = useState<Record<string, TestRun>>({});
  const [running, setRunning] = useState(false);
  const [cursorLine, setCursorLine] = useState(2);

  const problem = problems.find((p) => p.id === problemId) ?? problems[0]!;
  const code = codes[problem.id] ?? problem.starterCode;
  const run = runs[problem.id] ?? null;

  useEffect(() => {
    const t = setTimeout(() => localStorage.setItem(storageKey, JSON.stringify({ problemId, code: codes, solved } satisfies Saved)), 500);
    return () => clearTimeout(t);
  }, [storageKey, problemId, codes, solved]);

  const latest = useRef({ problem, code });
  useEffect(() => {
    latest.current = { problem, code };
  }, [problem, code]);

  // The mentor sees the editor as it is typed, and again as soon as it joins.
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => {
      void room.localParticipant.sendText(JSON.stringify({ problemId, code, cursorLine }), { topic: TOPIC_EDITOR }).catch(() => undefined);
    }, 400);
    return () => clearTimeout(t);
  }, [room, live, problemId, code, cursorLine]);

  const execute = useCallback(async () => {
    const { problem: p, code: c } = latest.current;
    setRunning(true);
    try {
      const result = await runTests(p, c);
      setRuns((r) => ({ ...r, [p.id]: result }));
      if (!result.fatalError && result.passed === result.total) setSolved((s) => (s.includes(p.id) ? s : [...s, p.id]));
      return { ...result, problemId: p.id };
    } finally {
      setRunning(false);
    }
  }, []);

  async function runFromButton() {
    const result = await execute();
    if (live) void sendCoachEvent(room, { type: "tests_run", run: result });
  }

  function openFromList(id: string) {
    if (id === problemId) return;
    setProblemId(id);
    if (live) void sendCoachEvent(room, { type: "problem_opened", problemId: id });
  }

  // What the mentor can do in the editor. The handlers read fresh state through refs.
  const actions = useRef({ execute, setProblemId });
  useEffect(() => {
    actions.current = { execute, setProblemId };
  });
  useEffect(() => {
    room.registerRpcMethod(RPC_HIGHLIGHT_LINE, async ({ payload }) => {
      const { line, note } = JSON.parse(payload) as { line: number; note?: string };
      editorRef.current?.highlight(line, note ?? "");
      return "ok";
    });
    room.registerRpcMethod(RPC_SUGGEST_LINE, async ({ payload }) => {
      const { line, code: suggestion } = JSON.parse(payload) as { line: number; code: string };
      editorRef.current?.suggest(line, suggestion);
      return "ok";
    });
    room.registerRpcMethod(RPC_RUN_TESTS, async () => JSON.stringify(await actions.current.execute()));
    room.registerRpcMethod(RPC_OPEN_PROBLEM, async ({ payload }) => {
      actions.current.setProblemId((JSON.parse(payload) as { problemId: string }).problemId);
      return "ok";
    });
    return () => {
      for (const m of [RPC_HIGHLIGHT_LINE, RPC_SUGGEST_LINE, RPC_RUN_TESTS, RPC_OPEN_PROBLEM]) room.unregisterRpcMethod(m);
    };
  }, [room]);

  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)_360px]">
      <ProblemList problems={problems} progress={progress} localSolved={solved} current={problemId} onOpen={openFromList} />

      <MentorEditor
        ref={editorRef}
        problem={problem}
        code={code}
        onChange={(c) => setCodes((all) => ({ ...all, [problem.id]: c }))}
        onCursor={setCursorLine}
        run={run}
        running={running}
        onRun={() => void runFromButton()}
      />

      {connected ? <VoicePanel /> : <StartPanel joining={joining} error={error} onJoin={onJoin} />}
    </div>
  );
}

function StartPanel({ joining, error, onJoin }: { joining: boolean; error: string | null; onJoin: () => void }) {
  const tips = [
    { icon: Target, text: "Explain your idea out loud. Kai reads your code as you type." },
    { icon: Footprints, text: "Stuck? Kai hints one step at a time: a question, the idea, the plan, then one line." },
    { icon: Sparkles, text: "When Kai suggests a line, press Tab to accept it." },
  ];
  return (
    <section className="product-frame flex flex-col items-center justify-center gap-6 p-6 text-center">
      <VoiceOrb size={120} />
      <div>
        <p className="text-[17px] font-semibold tracking-[-0.01em]">Kai, your coding mentor</p>
        <p className="mt-1 text-[13px] text-[var(--text-3)]">Talks you through the problem. Never hands you the answer.</p>
      </div>
      <ul className="w-full space-y-2 text-left">
        {tips.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3 rounded-xl border border-ink/[0.06] bg-ink/[0.02] p-3 text-[13px] text-[var(--text-2)]">
            <Icon className="mt-0.5 size-4 shrink-0 text-[var(--text-3)]" />
            {text}
          </li>
        ))}
      </ul>
      <Button size="lg" onClick={onJoin} disabled={joining} className="btn-brand h-11 w-full text-[14px]">
        {joining ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Mic data-icon="inline-start" />}
        {joining ? "Connecting…" : "Talk to Kai"}
      </Button>
      <p className="text-[13px] text-[var(--text-4)]">You can code without a call. Your work is saved in this browser.</p>
      {error && <p role="alert" className="w-full rounded-lg border border-[#eb5757]/30 bg-[#eb5757]/10 px-3 py-2 text-[13px] text-danger-text">{error}</p>}
    </section>
  );
}

const stateLabel: Record<string, string> = {
  disconnected: "Joining…",
  connecting: "Connecting…",
  initializing: "Getting ready…",
  idle: "Getting ready…",
  listening: "Listening to you",
  thinking: "Thinking…",
  speaking: "Speaking",
};

function VoicePanel() {
  const room = useRoomContext();
  const connection = useConnectionState();
  const { state, audioTrack, agent } = useVoiceAssistant();
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const transcriptions = useTranscriptions();
  const scrollRef = useRef<HTMLDivElement>(null);
  const live = connection === ConnectionState.Connected && !!agent;

  const lines = useMemo(
    () =>
      transcriptions
        .filter((t) => t.text.trim())
        .map((t) => ({ id: t.streamInfo.id, you: t.participantInfo.identity === room.localParticipant.identity, text: t.text })),
    [transcriptions, room.localParticipant.identity],
  );
  const lastText = lines.at(-1)?.text;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines.length, lastText]);

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <section className="product-frame flex flex-col overflow-hidden">
        <div className="flex items-center gap-4 px-4 py-4">
          <div className="live-orb shrink-0" data-state={agent ? state : "connecting"}>
            <VoiceOrb size={56} rings={false} />
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold tracking-[-0.01em]">Kai</p>
            <p className="mt-0.5 flex items-center gap-2 text-[13px] text-[var(--text-3)]">
              <span className={cn("size-1.5 rounded-full", !live ? "animate-pulse bg-amber-300" : state === "speaking" ? "bg-brand-text" : state === "listening" ? "bg-emerald-400" : "bg-[var(--text-4)]")} />
              {live ? stateLabel[state] ?? state : "Connecting…"}
            </p>
            <p role="status" className="sr-only">{live ? "Connected to Kai" : "Connecting to Kai"}</p>
          </div>
          <BarVisualizer state={state} barCount={5} track={audioTrack} className="wave-bars ml-auto flex h-8 w-16 items-center justify-center gap-1" />
        </div>
        <div className="flex items-center justify-center gap-3 border-t border-ink/[0.06] bg-deep/40 px-5 py-3.5">
          <button
            type="button"
            onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
            aria-label={isMicrophoneEnabled ? "Mute microphone" : "Unmute microphone"}
            aria-pressed={!isMicrophoneEnabled}
            className={cn(
              "flex size-10 items-center justify-center rounded-full transition-colors",
              isMicrophoneEnabled ? "bg-ink/[0.07] ring-1 ring-ink/10 hover:bg-ink/[0.12]" : "bg-[#eb5757]/15 text-danger-text ring-1 ring-[#eb5757]/40",
            )}
          >
            {isMicrophoneEnabled ? <Mic className="size-[17px]" /> : <MicOff className="size-[17px]" />}
          </button>
          <Button onClick={() => void room.disconnect()} className="btn-danger h-10 px-5 text-[13px]">
            <PhoneOff data-icon="inline-start" /> End session
          </Button>
        </div>
      </section>
      <aside className="glass flex min-h-[260px] flex-1 flex-col overflow-hidden rounded-[14px]">
        <div className="flex items-center justify-between border-b border-ink/[0.06] px-4 py-3">
          <p className="text-[13px] font-semibold">Conversation</p>
          <span className="text-[13px] text-[var(--text-4)]">{lines.length ? `${lines.length} message${lines.length === 1 ? "" : "s"}` : "Waiting"}</span>
        </div>
        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto scroll-smooth p-4">
          {lines.length === 0 ? (
            <p className="flex h-full items-center justify-center text-center text-[13px] text-[var(--text-3)]">The conversation appears here as you talk.</p>
          ) : (
            lines.map((l) =>
              l.you ? (
                <div key={l.id} className="flex justify-end">
                  <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink/[0.08] px-3.5 py-2 text-[13.5px] leading-relaxed ring-1 ring-ink/10"><span className="sr-only">You: </span>{l.text}</p>
                </div>
              ) : (
                <div key={l.id} className="flex items-start gap-2.5">
                  <VoiceOrb size={22} rings={false} className="mt-0.5 shrink-0" />
                  <p className="max-w-[85%] rounded-2xl rounded-tl-md bg-ink/[0.045] px-3.5 py-2 text-[13.5px] leading-relaxed text-[var(--text-2)] ring-1 ring-ink/[0.07]"><span className="sr-only">Kai: </span>{l.text}</p>
                </div>
              ),
            )
          )}
        </div>
      </aside>
    </div>
  );
}

function ProblemList({
  problems,
  progress,
  localSolved,
  current,
  onOpen,
}: {
  problems: Problem[];
  progress: MentorProgress | null;
  localSolved: string[];
  current: string;
  onOpen: (id: string) => void;
}) {
  const rowOf = (id: string) => progress?.problems.find((r) => r.problemId === id);
  const statusOf = (id: string) => (localSolved.includes(id) ? "solved" : (rowOf(id)?.status ?? "new"));
  const solvedCount = problems.filter((p) => statusOf(p.id) === "solved").length;
  const next = upNext(progress, localSolved, current);

  return (
    <nav className="product-frame flex max-h-[440px] flex-col overflow-hidden lg:max-h-none" aria-label="Problems">
      <div className="border-b border-ink/[0.06] px-4 py-3">
        <p className="flex items-baseline justify-between text-[13px] font-medium text-[var(--text-3)]">
          Problems <span className="tabular-nums text-[var(--text-4)]">{solvedCount} of {problems.length} solved</span>
        </p>
        <div className="mt-2 flex gap-1" role="img" aria-label={`${solvedCount} of ${problems.length} solved`}>
          {problems.map((p) => (
            <span
              key={p.id}
              className={cn(
                "h-1 flex-1 rounded-full",
                statusOf(p.id) === "solved" ? "bg-emerald-500" : statusOf(p.id) === "tried" ? "bg-amber-400" : "bg-ink/10",
              )}
            />
          ))}
        </div>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {problems.map((p) => {
          const status = statusOf(p.id);
          const row = rowOf(p.id);
          const help = row?.help ? HELP_LABEL[row.help] : null;
          const tip = status === "solved" ? (help ?? "Solved") : status === "tried" && row ? `Tried · ${row.bestPassed} of ${row.totalTests} tests` : "Not tried yet";
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onOpen(p.id)}
                aria-current={p.id === current || undefined}
                title={tip}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors",
                  p.id === current ? "bg-ink/[0.07] font-medium" : "text-[var(--text-2)] hover:bg-ink/[0.04]",
                )}
              >
                <StatusDot status={status} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{p.title}<span className="sr-only">, {tip}</span></span>
                  <span className="block truncate text-[13px] font-normal text-[var(--text-3)]">{p.pattern}</span>
                </span>
                <span className={cn("text-[13px] capitalize", p.difficulty === "easy" ? "text-emerald-800 dark:text-emerald-400" : "text-amber-800 dark:text-amber-400")}>{p.difficulty}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {next && (
        <button
          type="button"
          onClick={() => onOpen(next.problemId)}
          className="m-2 mt-0 rounded-lg border border-ink/[0.08] bg-ink/[0.03] px-3 py-2.5 text-left transition-colors hover:border-ink/20"
        >
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-3)]">
            <Target className="size-3" /> Up next
          </span>
          <span className="mt-0.5 block truncate text-[13px] font-medium">{next.title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-[var(--text-3)]">{next.reason}</span>
        </button>
      )}
    </nav>
  );
}

function StatusDot({ status }: { status: "new" | "tried" | "solved" }) {
  if (status === "solved")
    return (
      <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white ring-1 ring-emerald-500">
        <Check className="size-2.5" strokeWidth={3} />
      </span>
    );
  if (status === "tried")
    return (
      <span className="flex size-4 shrink-0 items-center justify-center rounded-full ring-1 ring-amber-400">
        <span className="size-1.5 rounded-full bg-amber-400" />
      </span>
    );
  return <span className="size-4 shrink-0 rounded-full ring-1 ring-ink/15" />;
}
