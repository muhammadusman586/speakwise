"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { AudioLines, Loader2, Pause, Play, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { api, apiBlob, type MarkerKind, type Replay, type ReplayMarker } from "@/lib/api";
import { cn } from "@/lib/utils";

const KINDS: Record<MarkerKind, { name: string; dot: string; band: string; text: string }> = {
  strong: { name: "Strong answers", dot: "bg-emerald-500", band: "bg-emerald-500/25", text: "text-emerald-600 dark:text-emerald-300" },
  filler: { name: "Fillers", dot: "bg-amber-400", band: "bg-amber-400/25", text: "text-amber-600 dark:text-amber-300" },
  hedge: { name: "Hedges", dot: "bg-orange-400", band: "bg-orange-400/25", text: "text-orange-600 dark:text-orange-300" },
  pause: { name: "Long pauses", dot: "bg-rose-400", band: "bg-rose-400/25", text: "text-rose-600 dark:text-rose-300" },
  "slow-start": { name: "Slow starts", dot: "bg-rose-300", band: "bg-rose-300/25", text: "text-rose-600 dark:text-rose-300" },
  fast: { name: "Too fast", dot: "bg-red-500", band: "bg-red-500/20", text: "text-red-600 dark:text-red-300" },
  grammar: { name: "Grammar", dot: "bg-teal-400", band: "bg-teal-400/20", text: "text-teal-600 dark:text-teal-300" },
};
const ORDER = Object.keys(KINDS) as MarkerKind[];

/** Start a little before a moment so you hear it in context. */
const LEAD_IN_SEC = 1.5;

const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; replay: Replay; audioUrl: string | null };

export function CallReplay({ sessionId }: { sessionId: string }) {
  const { getToken } = useAuth();
  const [load, setLoad] = useState<Load>({ state: "loading" });

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const token = await getToken();
        const replay = await api<Replay>(`/api/sessions/${sessionId}/replay`, { token });
        if (replay.recording) {
          const blob = await apiBlob(`/api/sessions/${sessionId}/recording`, { token }).catch(() => null);
          if (blob) url = URL.createObjectURL(blob);
        }
        if (!cancelled) setLoad({ state: "ready", replay, audioUrl: url });
      } catch (e) {
        if (!cancelled) setLoad({ state: "error", message: e instanceof Error ? e.message : "Could not load the replay" });
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [getToken, sessionId]);

  return (
    <Card className="mt-6 gap-0 p-0">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/[0.06] p-6 pb-5">
        <div>
          <h2 className="flex items-center gap-2 text-[14px] font-semibold">
            <AudioLines className="size-4 text-[var(--text-3)]" /> Replay your call
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--text-3)]">Click a mark to hear that moment again.</p>
        </div>
      </div>
      {load.state === "loading" ? (
        <div className="flex items-center gap-2 p-6 text-[13px] text-[var(--text-3)]">
          <Loader2 className="size-4 animate-spin" /> Loading the replay…
        </div>
      ) : load.state === "error" ? (
        <p className="p-6 text-[13px] text-danger-text">{load.message}</p>
      ) : (
        <Player replay={load.replay} audioUrl={load.audioUrl} />
      )}
    </Card>
  );
}

function Player({ replay, audioUrl }: { replay: Replay; audioUrl: string | null }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hidden, setHidden] = useState<Set<MarkerKind>>(new Set());
  const [active, setActive] = useState<ReplayMarker | null>(null);
  const offset = replay.recording?.offsetSec ?? 0;
  const duration = Math.max(replay.durationSec, 1);

  const counts = useMemo(() => {
    const c = {} as Record<MarkerKind, number>;
    for (const m of replay.markers) c[m.kind] = (c[m.kind] ?? 0) + 1;
    return c;
  }, [replay.markers]);
  const shown = replay.markers.filter((m) => !hidden.has(m.kind));
  const nowSaying = replay.segments.find((s) => time >= s.start && time <= s.end + 0.3);

  // Keep the clock in call time. MediaRecorder files often report no duration, so we use ours.
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    let raf = 0;
    const tick = () => {
      setTime(Math.min(duration, Math.max(0, el.currentTime - offset)));
      raf = requestAnimationFrame(tick);
    };
    const onPlay = () => {
      setPlaying(true);
      raf = requestAnimationFrame(tick);
    };
    const onPause = () => {
      setPlaying(false);
      cancelAnimationFrame(raf);
      setTime(Math.min(duration, Math.max(0, el.currentTime - offset)));
    };
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onPause);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onPause);
    };
  }, [duration, offset]);

  function seek(callSec: number, play = true) {
    const t = Math.min(duration, Math.max(0, callSec));
    setTime(t);
    const el = audio.current;
    if (!el) return;
    el.currentTime = Math.max(0, t + offset);
    if (play) void el.play().catch(() => undefined);
  }

  function jump(m: ReplayMarker) {
    setActive(m);
    seek(m.at - LEAD_IN_SEC);
  }

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
  }

  const pct = (sec: number) => `${Math.min(100, Math.max(0, (sec / duration) * 100))}%`;

  return (
    <div className="p-6">
      {audioUrl && <audio ref={audio} src={audioUrl} preload="auto" className="hidden" />}

      <div className="flex flex-wrap items-center gap-2">
        {ORDER.filter((k) => counts[k]).map((k) => {
          const off = hidden.has(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={!off}
              onClick={() => setHidden((h) => { const n = new Set(h); if (off) n.delete(k); else n.add(k); return n; })}
              className={cn("chip gap-1.5 transition-opacity", off && "opacity-45")}
            >
              <span className={cn("size-2 rounded-full", KINDS[k].dot)} /> {KINDS[k].name} <span className="tabular-nums text-[var(--text-4)]">{counts[k]}</span>
            </button>
          );
        })}
        {!replay.markers.length && <p className="text-[12.5px] text-[var(--text-3)]">Nothing stood out in this call. Nice and steady.</p>}
      </div>

      <div className="mt-5 flex items-center gap-4">
        <button
          type="button"
          onClick={toggle}
          disabled={!audioUrl}
          aria-label={playing ? "Pause" : "Play"}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity disabled:opacity-30"
        >
          {playing ? <Pause className="size-[18px]" /> : <Play className="ml-0.5 size-[18px]" />}
        </button>

        <div className="min-w-0 flex-1">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Call timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(time)}
            aria-valuetext={`${clock(time)} of ${clock(duration)}`}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              seek(((e.clientX - r.left) / r.width) * duration, !!audioUrl && !audio.current?.paused);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") seek(time + 5, playing);
              else if (e.key === "ArrowLeft") seek(time - 5, playing);
              else if (e.key === " ") {
                e.preventDefault();
                toggle();
              }
            }}
            className="relative h-16 cursor-pointer rounded-lg bg-ink/[0.03] ring-1 ring-ink/[0.06] outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
          >
            {/* Who was speaking: you on the top lane, the coach on the bottom. */}
            {replay.segments.map((s, i) => (
              <span
                key={i}
                className={cn("absolute h-3 rounded-sm", s.speaker === "user" ? "top-[18px] bg-ink/25" : "bottom-[14px] bg-ink/10")}
                style={{ left: pct(s.start), width: `max(2px, calc(${pct(s.end)} - ${pct(s.start)}))` }}
              />
            ))}
            {shown.filter((m) => m.end !== undefined).map((m, i) => (
              <span key={`b${i}`} className={cn("absolute inset-y-1 rounded-sm", KINDS[m.kind].band)} style={{ left: pct(m.at), width: `max(3px, calc(${pct(m.end!)} - ${pct(m.at)}))` }} />
            ))}
            {shown.map((m, i) => (
              <button
                key={`m${i}`}
                type="button"
                title={`${clock(m.at)} · ${m.label}${m.detail ? ` · ${m.detail}` : ""}`}
                aria-label={`${m.label} at ${clock(m.at)}`}
                onClick={(e) => {
                  e.stopPropagation();
                  jump(m);
                }}
                className={cn("absolute top-1 size-2.5 -translate-x-1/2 rounded-full ring-2 ring-background transition-transform hover:scale-150", KINDS[m.kind].dot, active === m && "scale-150")}
                style={{ left: pct(m.at) }}
              />
            ))}
            <span className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground" style={{ left: pct(time) }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-[var(--text-4)]">
            <span>{clock(time)}</span>
            <span className="flex gap-3">
              <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-sm bg-ink/25" /> You</span>
              <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-sm bg-ink/10" /> Coach</span>
            </span>
            <span>{clock(duration)}</span>
          </div>
        </div>
      </div>

      {!audioUrl && (
        <p className="mt-4 rounded-lg border border-dashed border-ink/10 px-3.5 py-2.5 text-[12.5px] text-[var(--text-3)]">
          There is no recording for this call, so you can see the moments but not hear them. New calls are recorded so you can listen back.
        </p>
      )}

      <p className="mt-4 min-h-[44px] rounded-lg bg-ink/[0.03] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--text-2)] ring-1 ring-ink/[0.06]" aria-live="polite">
        {nowSaying ? (
          <>
            <span className="mr-2 text-[11px] font-semibold tracking-[0.08em] text-[var(--text-4)] uppercase">{nowSaying.speaker === "user" ? "You" : "Coach"}</span>
            {nowSaying.text}
          </>
        ) : (
          <span className="text-[var(--text-4)]">{playing ? "…" : "Press play or pick a moment below."}</span>
        )}
      </p>

      {shown.length > 0 && (
        <ul className="mt-4 grid max-h-[300px] gap-1 overflow-y-auto sm:grid-cols-2">
          {shown.map((m, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => jump(m)}
                className={cn("flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-ink/[0.04]", active === m && "bg-ink/[0.05]")}
              >
                <span className="mt-0.5 w-9 shrink-0 text-[11.5px] tabular-nums text-[var(--text-4)]">{clock(m.at)}</span>
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", KINDS[m.kind].dot)} />
                <span className="min-w-0">
                  <span className={cn("block text-[13px] font-medium", KINDS[m.kind].text)}>{m.label}</span>
                  {m.detail && <span className="block truncate text-[12px] text-[var(--text-3)]">{m.detail}</span>}
                </span>
                {audioUrl && <RotateCcw className="mt-1 ml-auto size-3.5 shrink-0 text-[var(--text-4)]" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
