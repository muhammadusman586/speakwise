import { EventEmitter } from "node:events";
import { initializeLogger, llm, voice } from "@livekit/agents";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SessionBrief } from "../src/api.js";
import { TOPIC_EDITOR, TOPIC_EVENT } from "../src/bridge.js";

const call = vi.hoisted(() => ({ session: null as unknown, brief: null as unknown }));

vi.mock("../src/config.js", () => ({ config: {} }));
vi.mock("../src/api.js", () => ({
  speakwiseApi: { brief: async () => call.brief, start: async () => ({}), status: async () => ({ status: "active" }) },
  sessionWrites: () => ({ uploader: { push() {} }, finish: async () => true }),
}));
vi.mock("@livekit/agents", async (importOriginal) => {
  const real = await importOriginal<typeof import("@livekit/agents")>();
  const { FakeLLM } = await import("../node_modules/@livekit/agents/dist/voice/testing/fake_llm.js");
  class Model extends FakeLLM {
    override chat(options: Parameters<InstanceType<typeof FakeLLM>["chat"]>[0]) {
      const chatCtx = options.chatCtx.copy();
      chatCtx.addMessage({ role: "user", content: "anything" });
      return super.chat({ ...options, chatCtx });
    }
    override lookup(input: string) {
      return { input, content: "What happened next?" };
    }
  }
  class Session extends real.voice.AgentSession {
    constructor() {
      super({ llm: new Model() });
      call.session = this;
    }
    override start({ agent }: { agent: voice.Agent }) {
      return super.start({ agent });
    }
  }
  const slowStream = { pushText() {}, endInput() {}, close() {}, next: async () => ({ done: true }) };
  class Service {
    close() {}
    stream = () => slowStream;
  }
  return {
    ...real,
    cli: { runApp() {} },
    inference: { STT: Service, LLM: Service, TTS: Service, TurnDetector: Service },
    voice: { ...real.voice, AgentSession: Session },
  };
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

async function startCall(overrides: Partial<SessionBrief> = {}) {
  call.brief = {
    sessionId: "s1",
    scenario: { id: "job-interview", title: "", aiRole: "", durationMin: 10 },
    instructions: "Coach",
    openingLine: "Tell me about yourself?",
    englishLevel: "B1",
    ...overrides,
  };
  const handlers = new Map<string, (reader: { readAll: () => Promise<string> }) => void>();
  const room = Object.assign(new EventEmitter(), {
    name: "room",
    remoteParticipants: new Map([["learner", { identity: "learner", kind: 0 }]]),
    localParticipant: { performRpc: async () => JSON.stringify({ starter: null }), sendText: async () => undefined },
    registerTextStreamHandler: (topic: string, handler: (reader: { readAll: () => Promise<string> }) => void) =>
      handlers.set(topic, handler),
  });
  const shutdown: (() => unknown)[] = [];
  const ctx = {
    job: { metadata: JSON.stringify({ sessionId: "s1" }) },
    room,
    connect: async () => undefined,
    shutdown() {},
    addShutdownCallback: (fn: () => unknown) => shutdown.push(fn),
  };
  const agent = (await import("../src/main.js")).default;
  await agent.entry(ctx as never);
  const session = call.session as voice.AgentSession;
  const spoken: string[] = [];
  const states: string[] = [];
  const reply = vi.spyOn(session, "generateReply");
  session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev) => states.push(ev.newState));
  session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => {
    if (ev.item instanceof llm.ChatMessage) {
      spoken.push(ev.item.role);
      states.push(ev.item.role);
    }
  });
  await settle();
  const asked = (text: string) => reply.mock.calls.filter(([options]) => String(options?.instructions).includes(text)).length;
  const user = (state: voice.UserState) => (session as unknown as { _updateUserState(s: voice.UserState): void })._updateUserState(state);
  return {
    states,
    spoken,
    nudges: () => asked("has been silent"),
    checkIns: () => asked("has not typed or spoken"),
    async wait(sec: number) {
      for (let i = 0; i < sec; i++) {
        const replies = reply.mock.calls.length;
        vi.advanceTimersByTime(1000);
        await new Promise((resolve) => setImmediate(resolve));
        if (reply.mock.calls.length > replies) await settle();
      }
    },
    async answer(text = "I worked in a bank.") {
      user("speaking");
      user("listening");
      session.generateReply({ userInput: text });
      await settle();
    },
    noise() {
      user("speaking");
      user("listening");
    },
    async send(topic: string, payload: unknown) {
      handlers.get(topic)!({ readAll: async () => JSON.stringify(payload) });
      await settle();
    },
    async end() {
      await session.close();
      for (const fn of shutdown) await fn();
    },
  };
}

let running: Awaited<ReturnType<typeof startCall>> | undefined;
const start = async (overrides?: Partial<SessionBrief>) => (running = await startCall(overrides));

beforeEach(() => {
  initializeLogger({ pretty: false, level: "silent" });
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
});
afterEach(async () => {
  await running?.end();
  vi.useRealTimers();
});

it("nudges a silent learner once after the opening line", async () => {
  const c = await start();
  await c.wait(60);
  expect(c.nudges()).toBe(1);
  expect(c.spoken).toEqual(["assistant", "assistant"]);
});

it("does not nudge again after a slow repeat", async () => {
  const c = await start();
  await c.wait(5);
  await c.send(TOPIC_EVENT, { type: "repeat_slowly" });
  expect(c.spoken).toEqual(["assistant", "assistant"]);
  await c.wait(40);
  expect(c.nudges()).toBe(0);
});

it("allows one more nudge once the learner has answered, but not after a noise", async () => {
  const c = await start();
  await c.wait(20);
  c.noise();
  await c.wait(20);
  expect(c.nudges()).toBe(1);
  c.states.length = 0;
  await c.answer();
  expect(c.states).toContain("user");
  expect(c.states.indexOf("user")).toBeLessThan(c.states.indexOf("speaking"));
  await c.wait(40);
  expect(c.nudges()).toBe(2);
});

it("nudges once in a resumed call", async () => {
  const c = await start({
    elapsedSec: 60,
    recentTurns: [
      { speaker: "agent", text: "Why?" },
      { speaker: "user", text: "Because." },
    ],
  });
  await c.wait(40);
  expect(c.nudges()).toBe(1);
});

it("never nudges in the level check", async () => {
  const c = await start({ scenario: { id: "placement", title: "", aiRole: "", durationMin: 5 } });
  await c.wait(40);
  expect(c.nudges()).toBe(0);
});

it("does not count typing as an answer and checks in once per quiet spell", async () => {
  const c = await start({ problem: { id: "p", title: "Two Sum", functionName: "twoSum", testCount: 1 } });
  await c.wait(35);
  expect(c.nudges()).toBe(1);
  await c.send(TOPIC_EDITOR, { code: "const a = 1;", cursorLine: 1 });
  await c.wait(150);
  expect(c.nudges()).toBe(1);
  expect(c.checkIns()).toBe(1);
});
