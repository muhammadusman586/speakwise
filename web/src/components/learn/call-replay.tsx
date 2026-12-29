"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { AudioLines, Pause, Play } from "lucide-react";
import { Card } from "@/components/ui/card";
import { api, type LanguageFeedback, type MarkerKind, type Replay, type ReplayMarker } from "@/lib/api";
import { loadRecording, seekRecording } from "./recording";
import { ThenAndNow, type Playback } from "./then-and-now";
import { groupMarks, keepMarks, pickMark, type MarkGroup } from "@/lib/replay-marks";
import { cn } from "@/lib/utils";

const KINDS: Record<MarkerKind, { name: string; dot: string; band: string; text: string }> = {
  strong: { name: "Strong answers", dot: "bg-emerald-500", band: "bg-emerald-500/25", text: "text-emerald-700 dark:text-emerald-300" },
  filler: { name: "Fillers", dot: "bg-amber-400", band: "bg-amber-400/25", text: "text-amber-700 dark:text-amber-300" },
  hedge: { name: "Unsure words", dot: "bg-orange-400", band: "bg-orange-400/25", text: "text-orange-700 dark:text-orange-300" },
  pause: { name: "Long pauses", dot: "bg-rose-400", band: "bg-rose-400/25", text: "text-rose-600 dark:text-rose-300" },
  "slow-start": { name: "Slow starts", dot: "bg-rose-300", band: "bg-rose-300/25", text: "text-rose-600 dark:text-rose-300" },
  fast: { name: "Too fast", dot: "bg-red-500", band: "bg-red-500/20", text: "text-red-700 dark:text-red-300" },
  grammar: { name: "Grammar", dot: "bg-teal-400", band: "bg-teal-400/20", text: "text-teal-600 dark:text-teal-300" },
};
const ORDER = Object.keys(KINDS) as MarkerKind[];

/** Start a little before a moment so you hear it in context. */
const LEAD_IN_SEC = 1.5;

const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; replay: Replay };

export function CallReplay({ sessionId, checkStatus }: { sessionId: string; checkStatus?: LanguageFeedback["status"] }) {
  const { getToken } = useAuth();
  const owner = useRef<{ audio: HTMLAudioElement; interrupt?: () => void } | null>(null);
  const claim = useCallback<Playback["claim"]>((audio, interrupt) => {
    if (owner.current && owner.current.audio !== audio) {
      owner.current.audio.pause();
      owner.current.interrupt?.();
    }
    owner.current = { audio, interrupt };
    return () => {
      if (owner.current?.audio === audio) owner.current = null;
    };
  }, []);
  const [load, setLoad] = useState<Load>({ state: "loading" });

  const [recording, setRecording] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const latestRequest = useRef(0);
  const shownRequest = useRef(0);
  const download = useRef<Promise<Blob | null> | null>(null);

  useEffect(() => {
    const request = ++latestRequest.current;
    (async () => {
      try {
        const token = await getToken();
        const replay = await api<Replay>(`/api/sessions/${sessionId}/replay`, { token });
        const info = replay.recording;
        if (info) {
          const fetchOnce = () => (download.current ??= loadRecording(sessionId, info, token).catch(() => (download.current = null)));
          setRecording((await download.current) ?? (await fetchOnce()));
        }
        if (request < shownRequest.current) return;
        shownRequest.current = request;
        setLoad((shown) => ({
          state: "ready",
          replay: shown.state === "ready" ? { ...replay, markers: keepMarks(shown.replay.markers, replay.markers) } : replay,
        }));
      } catch (e) {
        if (request < latestRequest.current) return;
        setLoad((shown) => (shown.state === "ready" ? shown : { state: "error", message: e instanceof Error ? e.message : "Could not load the replay" }));
      }
    })();
  }, [checkStatus, getToken, sessionId]);

  useEffect(() => {
    if (!recording) return;
    const url = URL.createObjectURL(recording);
    setAudioUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recording]);

  if (load.state === "loading") return null;
  return (
    <>
      {load.state === "error" || audioUrl ? <ReplayCard claim={claim} load={load} audioUrl={audioUrl} /> : null}
      <ThenAndNow claim={claim} sessionId={sessionId} checkStatus={checkStatus} latestUrl={load.state === "ready" ? audioUrl : null} />
    </>
  );
}

function ReplayCard({ load, audioUrl, claim }: Playback & { load: Exclude<Load, { state: "loading" }>; audioUrl: string | null }) {
  return (
    <Card className="mt-6 gap-0 p-0">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/[0.06] p-6 pb-5">
        <div>
          <h2 className="flex items-center gap-2 text-[14px] font-semibold">
            <AudioLines className="size-4 text-[var(--text-3)]" /> Replay your call
          </h2>
          <p className="mt-1 text-[13px] text-[var(--text-3)]">Click a mark to hear that moment again.</p>
        </div>
      </div>
      {load.state === "error" ? (
        <p role="alert" className="p-6 text-[13px] text-danger-text">{load.message}</p>
      ) : (
        <Player claim={claim} replay={load.replay} audioUrl={audioUrl} />
      )}
    </Card>
  );
}

function Player({ replay, audioUrl, claim }: Playback & { replay: Replay; audioUrl: string | null }) {
  const audio = useRef<HTMLAudioElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const lastX = useRef(0);
  const drawn = useRef<{ markers: ReplayMarker[]; groups: MarkGroup<ReplayMarker>[] } | null>(null);
  const [width, setWidth] = useState(0);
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

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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

  function start(el: HTMLAudioElement) {
    claim(el);
    void el.play().catch(() => undefined);
  }

  function seek(callSec: number, play = true) {
    const t = Math.min(duration, Math.max(0, callSec));
    setTime(t);
    const el = audio.current;
    if (!el) return;
    seekRecording(el, t, offset);
    if (play) start(el);
  }

  function jump(m: ReplayMarker) {
    setActive(m);
    seek(m.at - LEAD_IN_SEC);
  }

  function press(group: ReplayMarker[], e: React.MouseEvent) {
    const again = e.detail === 0 || (active && group.includes(active) && Math.abs(e.clientX - lastX.current) < 5);
    lastX.current = e.clientX;
    const x = e.clientX - track.current!.getBoundingClientRect().left;
    jump(pickMark(group, active, again ? null : { all: shown, x, xOf }));
  }

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) start(el);
    else el.pause();
  }

  const xOf = (m: ReplayMarker) => Math.min(1, Math.max(0, m.at / duration)) * width;
  const groups = width ? groupMarks(shown, xOf) : [];

  useLayoutEffect(() => {
    const before = drawn.current;
    drawn.current = { markers: replay.markers, groups };
    if (!before || before.markers === replay.markers) return;
    const buttons = [...track.current!.querySelectorAll("button")];
    const focused = before.groups[buttons.findIndex((button) => button === document.activeElement)]?.marks;
    if (!focused) return;
    const mark = active && focused.includes(active) ? active : focused[0]!;
    buttons[groups.findIndex((group) => group.marks.includes(mark))]?.focus({ preventScroll: true });
  });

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
              className={cn("chip gap-1.5 transition-colors", off && "text-[var(--text-4)]!")}
            >
              <span className={cn("size-2 rounded-full transition-opacity", KINDS[k].dot, off && "opacity-45")} /> {KINDS[k].name} <span className="tabular-nums text-[var(--text-4)]">{counts[k]}</span>
            </button>
          );
        })}
        {!replay.markers.length && <p className="text-[13px] text-[var(--text-3)]">Nothing stood out in this call. Nice and steady.</p>}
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
          <div ref={track} className="relative h-16">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Call timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(time)}
              aria-valuetext={`${clock(time)} of ${clock(duration)}`}
              onClick={(e) => {
                setActive(null);
                const r = e.currentTarget.getBoundingClientRect();
                seek(((e.clientX - r.left) / r.width) * duration);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") seek(time + 5, playing);
                else if (e.key === "ArrowLeft") seek(time - 5, playing);
                else if (e.key === "Home" || e.key === "End") {
                  e.preventDefault();
                  seek(e.key === "Home" ? 0 : duration, playing);
                } else if (e.key === " ") {
                  e.preventDefault();
                  toggle();
                }
              }}
              className={cn("absolute inset-0 cursor-pointer rounded-lg bg-ink/[0.03] ring-1 ring-ink/[0.06]", FOCUS)}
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
            </div>
            {groups.map((group, i) => (
              <button
                key={i}
                type="button"
                title={group.marks.map((m) => `${clock(m.at)} · ${m.label}${m.detail ? ` · ${m.detail}` : ""}`).join("\n")}
                aria-label={group.marks.map((m) => `${m.label} at ${clock(m.at)}`).join(", ")}
                onClick={(e) => press(group.marks, e)}
                className={cn("absolute top-0 h-6 cursor-pointer rounded-full", FOCUS)}
                style={{ left: group.left, width: group.width }}
              >
                {group.marks.map((m, j) => (
                  <span
                    key={j}
                    className={cn("absolute top-1 size-2.5 -translate-x-1/2 rounded-full ring-2 ring-background transition-transform hover:scale-150", KINDS[m.kind].dot, active === m && "scale-150")}
                    style={{ left: xOf(m) - group.left }}
                  />
                ))}
              </button>
            ))}
            <span className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground" style={{ left: pct(time) }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[13px] tabular-nums text-[var(--text-4)]">
            <span>{clock(time)}</span>
            <span className="flex gap-3">
              <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-sm bg-ink/25" /> You</span>
              <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-sm bg-ink/10" /> Coach</span>
            </span>
            <span>{clock(duration)}</span>
          </div>
        </div>
      </div>

      {active && (
        <p className="mt-3 text-sm" role="status">
          <span className={cn("font-medium", KINDS[active.kind].text)}>{active.label}</span>
          {active.detail && <span className="ml-2">{active.detail}</span>}
        </p>
      )}

      <p className="mt-4 min-h-[44px] rounded-lg bg-ink/[0.03] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--text-2)] ring-1 ring-ink/[0.06]">
        {nowSaying ? (
          <>
            <span className="mr-2 text-[13px] font-semibold tracking-[0.08em] text-[var(--text-4)] uppercase">{nowSaying.speaker === "user" ? "You" : "Coach"}</span>
            {nowSaying.text}
          </>
        ) : (
          <span className="text-[var(--text-4)]">{playing ? "…" : "Press play or pick a mark."}</span>
        )}
      </p>
    </div>
  );
}
