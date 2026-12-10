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
  TrackToggle,
  useConnectionState,
  useRoomContext,
  useTranscriptions,
  useVoiceAssistant,
} from "@livekit/components-react";
import { ConnectionState, Track } from "livekit-client";
import { ArrowLeft, Mic, PhoneOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/landing/logo";
import { api, type Scenario } from "@/lib/api";
import { cn } from "@/lib/utils";

type Conn = { serverUrl: string; token: string };

export function PracticeCall({ sessionId, scenario, targetRole }: { sessionId: string; scenario: Scenario; targetRole: string }) {
  const { getToken } = useAuth();
  const router = useRouter();
  const [conn, setConn] = useState<Conn | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ended = useRef(false);

  async function join() {
    setJoining(true);
    setError(null);
    try {
      // Ask for the microphone first so the browser prompt appears before the AI starts talking.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      const res = await api<Conn>(`/api/sessions/${sessionId}/token`, { method: "POST", token: await getToken(), body: {} });
      setConn(res);
    } catch (e) {
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      setError(denied ? "Microphone access was blocked. Allow it in your browser's address bar and try again." : e instanceof Error ? e.message : "Could not start the call");
      setJoining(false);
    }
  }

  const finish = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    router.push(`/sessions/${sessionId}`);
  }, [router, sessionId]);

  return (
    <div className="flex min-h-screen flex-col bg-grid">
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
          <Logo />
          <Link href="/dashboard" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <ArrowLeft data-icon="inline-start" /> Dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8">
        {!conn ? (
          <Card className="mx-auto w-full max-w-xl">
            <CardHeader>
              <Badge variant="secondary" className="mb-1 w-fit">AI plays: {scenario.aiRole}</Badge>
              <CardTitle className="text-2xl">{scenario.title}</CardTitle>
              <CardDescription>{scenario.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>Role: {targetRole}. About {scenario.defaultDurationMin} minutes.</li>
                <li>Use headphones in a quiet room for the most accurate feedback.</li>
                <li>Answer out loud like a real conversation. End the call whenever you&apos;re done.</li>
              </ul>
              <Button size="lg" onClick={join} disabled={joining}>
                <Mic data-icon="inline-start" /> {joining ? "Connecting…" : "Start the call"}
              </Button>
              {error && <p className="text-sm text-destructive">{error}</p>}
            </CardContent>
          </Card>
        ) : (
          <LiveKitRoom
            serverUrl={conn.serverUrl}
            token={conn.token}
            connect
            audio
            video={false}
            onDisconnected={finish}
            onError={(e) => setError(e.message)}
            className="flex flex-1 flex-col"
          >
            <CallView scenario={scenario} onEnd={finish} />
            <RoomAudioRenderer />
            <StartAudio label="Click to enable audio" className={cn(buttonVariants(), "fixed bottom-6 left-1/2 -translate-x-1/2")} />
            {error && <p className="mt-4 text-center text-sm text-destructive">{error}</p>}
          </LiveKitRoom>
        )}
      </main>
    </div>
  );
}

const stateLabel: Record<string, string> = {
  disconnected: "Waiting for the interviewer…",
  connecting: "Connecting…",
  initializing: "Getting ready…",
  idle: "Getting ready…",
  listening: "Listening to you",
  thinking: "Thinking…",
  speaking: "Speaking",
};

function useElapsed(running: boolean) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function CallView({ scenario, onEnd }: { scenario: Scenario; onEnd: () => void }) {
  const room = useRoomContext();
  const connection = useConnectionState();
  const { state, audioTrack, agent } = useVoiceAssistant();
  const transcriptions = useTranscriptions();
  const elapsed = useElapsed(connection === ConnectionState.Connected && !!agent);
  const bottomRef = useRef<HTMLDivElement>(null);

  const lines = useMemo(
    () =>
      transcriptions
        .filter((t) => t.text.trim())
        .map((t) => ({
          id: t.streamInfo.id,
          you: t.participantInfo.identity === room.localParticipant.identity,
          text: t.text,
        })),
    [transcriptions, room.localParticipant.identity],
  );

  useEffect(() => {
    // Braces matter: newer browsers return a Promise from scrollIntoView, which React would treat as a cleanup.
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lines.length]);

  async function end() {
    await room.disconnect();
    onEnd();
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col items-center gap-5 py-8">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className={cn("size-2 rounded-full", agent ? "bg-emerald-500" : "bg-amber-500 animate-pulse")} />
            {scenario.aiRole} · {agent ? stateLabel[state] ?? state : stateLabel.disconnected}
            <span className="tabular-nums">· {elapsed}</span>
          </div>
          <BarVisualizer
            state={state}
            barCount={7}
            track={audioTrack}
            className="flex h-28 w-full max-w-sm items-center justify-center gap-2 [&>[data-lk-highlighted=true]]:bg-primary [&>span]:min-h-3 [&>span]:w-6 [&>span]:rounded-full [&>span]:bg-primary/25 [&>span]:transition-all"
          />
          <div className="flex items-center gap-3">
            <TrackToggle source={Track.Source.Microphone} className={buttonVariants({ variant: "outline", size: "lg" })}>
              Mic
            </TrackToggle>
            <Button size="lg" variant="destructive" onClick={end}>
              <PhoneOff data-icon="inline-start" /> End call &amp; get feedback
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="flex-1">
        <CardHeader>
          <CardTitle className="text-base">Live transcript</CardTitle>
        </CardHeader>
        <CardContent className="max-h-[40vh] space-y-3 overflow-y-auto">
          {lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">The conversation will appear here as you talk.</p>
          ) : (
            lines.map((l) => (
              <div key={l.id} className={cn("flex", l.you ? "justify-end" : "justify-start")}>
                <p className={cn("max-w-[80%] rounded-2xl px-4 py-2 text-sm", l.you ? "bg-primary text-primary-foreground" : "bg-muted")}>
                  {l.text}
                </p>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </CardContent>
      </Card>
    </div>
  );
}
