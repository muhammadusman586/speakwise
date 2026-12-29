"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { Pause, Play } from "lucide-react";
import { Card } from "@/components/ui/card";
import { api, type LanguageFeedback, type RecordingInfo } from "@/lib/api";
import { loadRecording, seekRecording } from "./recording";

type Clip = {
  sessionId: string;
  completedAt: string;
  start: number;
  end: number;
  text: string;
  fillersPerMinute: number;
  recording: RecordingInfo;
};

type Comparison = { question: string; first: Clip; latest: Clip };

export type Playback = { claim: (audio: HTMLAudioElement, interrupt?: () => void) => () => void };

export function ThenAndNow({ sessionId, checkStatus, latestUrl, claim }: Playback & { sessionId: string; checkStatus?: LanguageFeedback["status"]; latestUrl: string | null }) {
  const { getToken } = useAuth();
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    getToken()
      .then((token) => api<{ comparison: Comparison | null }>(`/api/sessions/${sessionId}/comparison`, { token }))
      .then(({ comparison }) => setComparison((shown) => shown ?? comparison))
      .catch(() => undefined);
  }, [checkStatus, getToken, sessionId]);

  if (!comparison) return null;
  return (
    <Card className="mt-6 gap-0 p-0" role="region" aria-label="Then and now">
      <div className="border-b border-ink/[0.06] p-5 sm:px-6">
        <h2 className="text-[14px] font-semibold">Then and now</h2>
        <p className="mt-1 text-[13px] text-[var(--text-2)]">{comparison.question}</p>
      </div>
      <div className="grid divide-y divide-ink/[0.06] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {[comparison.first, comparison.latest].map((clip, i) => (
          <Answer claim={claim} key={clip.sessionId} clip={clip} label={i ? "This call" : "First call"}
            url={i ? latestUrl : null} active={active === clip.sessionId} setActive={setActive} />
        ))}
      </div>
    </Card>
  );
}

function Answer({ clip, label, url, active, setActive, claim }: Playback & {
  clip: Clip;
  label: string;
  url: string | null;
  active: boolean;
  setActive: (id: string | null) => void;
}) {
  const { getToken } = useAuth();
  const audio = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const cached = useRef<string | null>(null);

  useEffect(() => () => {
    if (cached.current) URL.revokeObjectURL(cached.current);
    cached.current = null;
  }, []);

  useEffect(() => {
    const el = audio.current;
    if (!active || !el) return;
    let cancelled = false;
    const release = claim(el, () => {
      cancelled = true;
      setActive(null);
    });
    let timer: ReturnType<typeof setTimeout>;
    const { offsetSec } = clip.recording;
    const finish = () => {
      el.pause();
      seekRecording(el, clip.start, offsetSec);
      setActive(null);
    };
    const schedule = () => {
      clearTimeout(timer);
      const left = clip.end + offsetSec - el.currentTime;
      if (left <= 0) finish();
      else if (!el.paused) timer = setTimeout(schedule, Math.max(10, left * 1000));
    };
    async function play(player: HTMLAudioElement) {
      if (!url && !cached.current) {
        const blob = await loadRecording(clip.sessionId, clip.recording, await getToken());
        if (cancelled) return;
        cached.current = URL.createObjectURL(blob);
      }
      if (cancelled) return;
      if (!player.src) player.src = url ?? cached.current!;
      const position = player.currentTime - offsetSec;
      if (position < clip.start || position >= clip.end) seekRecording(player, clip.start, offsetSec);
      await player.play();
    }
    el.addEventListener("playing", schedule);
    el.addEventListener("timeupdate", schedule);
    el.addEventListener("ended", finish);
    play(el).catch(() => {
      if (!cancelled) {
        setFailed(true);
        setActive(null);
      }
    });
    return () => {
      cancelled = true;
      release();
      clearTimeout(timer);
      el.removeEventListener("playing", schedule);
      el.removeEventListener("timeupdate", schedule);
      el.removeEventListener("ended", finish);
      el.pause();
    };
  }, [active, claim, clip, getToken, setActive, url]);

  const action = active ? playing ? "Pause" : "Cancel" : "Play";
  return (
    <div className="flex min-w-0 flex-col gap-3 p-5 sm:px-6">
      <audio ref={audio} onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`${action} ${label.toLowerCase()}`} aria-busy={active && !playing}
          onClick={() => { setFailed(false); setActive(active ? null : clip.sessionId); }}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-card">
          {active ? <Pause className="size-[18px]" /> : <Play className="ml-0.5 size-[18px]" />}
        </button>
        <div>
          <h3 className="text-[14px] font-semibold">{label}</h3>
          <time className="text-[13px] text-[var(--text-3)]" dateTime={clip.completedAt}>
            {new Date(clip.completedAt).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })}
          </time>
        </div>
      </div>
      {failed && <p role="alert" className="text-[13px] text-danger-text">Couldn’t play this clip.</p>}
      <p className="line-clamp-3 text-[13.5px] leading-relaxed text-[var(--text-2)]">{clip.text}</p>
      <span className="chip mt-auto self-start tabular-nums">{clip.fillersPerMinute} fillers/min</span>
    </div>
  );
}
