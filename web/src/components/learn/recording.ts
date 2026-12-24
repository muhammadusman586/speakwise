import { apiBlob, type RecordingInfo } from "@/lib/api";

export async function loadRecording(sessionId: string, recording: RecordingInfo, token: string | null) {
  const parts = await Promise.all(Array.from({ length: recording.parts ?? 1 }, (_, part) =>
    apiBlob(`/api/sessions/${sessionId}/recording?part=${part}`, { token })));
  return new Blob(parts, { type: recording.mime });
}

export function seekRecording(audio: HTMLAudioElement, callSec: number, offsetSec: number) {
  audio.currentTime = Math.max(0, callSec + offsetSec);
}
