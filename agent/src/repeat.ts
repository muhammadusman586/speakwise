import { ReadableStream } from "node:stream/web";
import { tts } from "@livekit/agents";
import type { AudioFrame } from "@livekit/rtc-node";

const SLOWER = 0.65;
const MIN_SPEED = 0.6;

export type Spoken = { role: string; text: string };

const sentences = (text: string) => text.trim().split(/(?<=[.!?])\s+/).filter(Boolean);

export const slowSpeed = (speed: number) => Math.max(MIN_SPEED, Math.round(speed * SLOWER * 100) / 100);

export function questionToRepeat(history: readonly Spoken[]): string | null {
  const lastLearner = history.findLastIndex((m) => m.role === "user");
  const coach = history.slice(lastLearner + 1).filter((m) => m.role === "assistant" && m.text.trim());
  const asked = coach.flatMap((m) => sentences(m.text)).findLast((s) => s.endsWith("?"));
  return asked ?? sentences(coach[0]?.text ?? "").at(-1) ?? null;
}

export function speak(voice: tts.TTS, text: string): ReadableStream<AudioFrame> {
  const stream = voice.stream();
  stream.pushText(text);
  stream.endInput();
  return new ReadableStream<AudioFrame>({
    async pull(controller) {
      const { value, done } = await stream.next();
      if (done || value === tts.SynthesizeStream.END_OF_STREAM) {
        stream.close();
        controller.close();
      } else controller.enqueue(value.frame);
    },
    cancel: () => stream.close(),
  });
}
