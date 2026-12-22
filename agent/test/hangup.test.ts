import { ReadableStream, type ReadableStreamDefaultController } from "node:stream/web";
import { initializeLogger, llm, voice } from "@livekit/agents";
import { AudioFrame } from "@livekit/rtc-node";
import { expect, it } from "vitest";
import { FakeSTT } from "../node_modules/@livekit/agents/dist/stt/testing/fake_stt.js";
import { FakeLLM } from "../node_modules/@livekit/agents/dist/voice/testing/fake_llm.js";

initializeLogger({ pretty: false, level: "silent" });

class Mic extends voice.AudioInput {
  private feed!: ReadableStreamDefaultController<AudioFrame>;
  constructor() {
    super();
    this.multiStream.addInputStream(new ReadableStream<AudioFrame>({ start: (controller) => { this.feed = controller; } }));
  }
  push(ms: number) {
    const samples = 16 * ms;
    this.feed.enqueue(new AudioFrame(new Int16Array(samples), 16_000, 1, samples));
  }
}

it("keeps a last sentence that is still being transcribed when the call closes", async () => {
  const last = "and that is why I left my last job";
  const session = new voice.AgentSession({
    stt: new FakeSTT({ fakeUserSpeeches: [{ startTime: 50, endTime: 200, transcript: last, sttDelay: 300 }] }),
    llm: new FakeLLM(),
    turnHandling: { turnDetection: "stt", endpointing: { minDelay: 3000, maxDelay: 3000 } },
  });
  const saved: string[] = [];
  session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => {
    if (ev.item instanceof llm.ChatMessage && ev.item.role === "user") saved.push(ev.item.textContent ?? "");
  });
  const mic = new Mic();
  session.input.audio = mic;
  await session.start({ agent: new voice.Agent({ instructions: "Coach" }) });
  mic.push(100);
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(saved).toEqual([]);
  await session.close();
  expect(saved).toEqual([last]);
});
