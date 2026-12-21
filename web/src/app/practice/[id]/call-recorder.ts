/**
 * Records the call in the browser: the learner's microphone and the coach's voice, mixed into one track.
 * The coach tells us where call time 0 is (TOPIC_CLOCK), so the replay lines up with the transcript.
 */
import { useEffect, useRef } from "react";
import { RoomEvent, Track, type LocalTrackPublication, type RemoteTrack, type Room, type TextStreamReader } from "livekit-client";
import { TOPIC_CLOCK } from "./coach-bridge";

export interface Recording {
  blob: Blob;
  /** Where call time 0 falls in the audio, in seconds. */
  offsetSec: number;
  durationSec: number;
}

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const BITRATE = 32_000;

class CallRecorder {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private sources = new Map<string, MediaStreamAudioSourceNode>();
  private startedAt: number | null = null;
  private callZero: number | null = null;
  private off: (() => void)[] = [];

  constructor(private readonly room: Room, onClock: (seconds: number) => void) {
    const onLocal = (pub: LocalTrackPublication) => {
      if (pub.source === Track.Source.Microphone && pub.track) this.attach(`local-${pub.trackSid}`, pub.track.mediaStreamTrack);
    };
    const onRemote = (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Audio && track.sid) this.attach(`remote-${track.sid}`, track.mediaStreamTrack);
    };
    room.on(RoomEvent.LocalTrackPublished, onLocal);
    room.on(RoomEvent.TrackSubscribed, onRemote);
    this.off.push(() => room.off(RoomEvent.LocalTrackPublished, onLocal), () => room.off(RoomEvent.TrackSubscribed, onRemote));
    room.localParticipant.audioTrackPublications.forEach(onLocal);
    room.remoteParticipants.forEach((p) => p.audioTrackPublications.forEach((pub) => pub.track && onRemote(pub.track)));

    try {
      room.registerTextStreamHandler(TOPIC_CLOCK, (reader: TextStreamReader) => {
        const receivedAt = performance.now();
        void reader
          .readAll()
          .then((raw) => {
            const { sinceStartMs } = JSON.parse(raw) as { sinceStartMs?: number };
            if (typeof sinceStartMs === "number" && this.callZero === null) {
              this.callZero = receivedAt - sinceStartMs;
              onClock(Math.floor(sinceStartMs / 1000));
            }
          })
          .catch(() => undefined);
      });
      this.off.push(() => room.unregisterTextStreamHandler(TOPIC_CLOCK));
    } catch {
      // Another recorder already listens on this room.
    }
  }

  private attach(key: string, track: MediaStreamTrack) {
    if (typeof MediaRecorder === "undefined" || typeof AudioContext === "undefined") return;
    if (this.sources.has(key) || track.readyState === "ended") return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.dest = this.ctx.createMediaStreamDestination();
    }
    void this.ctx.resume().catch(() => undefined);
    const source = this.ctx.createMediaStreamSource(new MediaStream([track]));
    source.connect(this.dest!);
    this.sources.set(key, source);
    this.start();
  }

  private start() {
    if (this.recorder || !this.dest) return;
    const mimeType = MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    try {
      this.recorder = new MediaRecorder(this.dest.stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: BITRATE });
    } catch {
      return;
    }
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.start(1000);
    this.startedAt = performance.now();
  }

  /** Stops recording and returns the audio, or null if nothing was recorded. */
  async stop(): Promise<Recording | null> {
    const rec = this.recorder;
    if (!rec || this.startedAt === null) return null;
    const stoppedAt = performance.now();
    if (rec.state !== "inactive") {
      await new Promise<void>((resolve) => {
        rec.onstop = () => resolve();
        rec.stop();
      });
    }
    this.dispose();
    if (!this.chunks.length) return null;
    const type = (rec.mimeType || this.chunks[0]!.type || "audio/webm").split(";")[0]!;
    return {
      blob: new Blob(this.chunks, { type }),
      offsetSec: this.callZero === null ? 0 : Math.round((this.callZero - this.startedAt) / 10) / 100,
      durationSec: Math.round((stoppedAt - this.startedAt) / 10) / 100,
    };
  }

  dispose() {
    this.off.splice(0).forEach((f) => f());
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.sources.forEach((s) => s.disconnect());
    this.sources.clear();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}

/** Starts recording as soon as there is audio in the room; call `stop()` on the result when the call ends. */
export function useCallRecorder(room: Room, onClock: (seconds: number) => void) {
  const ref = useRef<CallRecorder | null>(null);
  useEffect(() => {
    const rec = new CallRecorder(room, onClock);
    ref.current = rec;
    return () => rec.dispose();
  }, [room, onClock]);
  return ref;
}
