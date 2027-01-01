import { initializeLogger, voice } from "@livekit/agents";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TOPIC_EDITOR, TOPIC_EVENT } from "../src/bridge.js";

const call = vi.hoisted(() => ({ session: null as unknown, problems: [] as unknown[] }));

vi.mock("../src/config.js", () => ({ config: {} }));
vi.mock("../src/api.js", () => ({ speakwiseApi: { mentorProblems: async () => ({ problems: call.problems }) } }));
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
      return { input, content: "What have you tried?", ttft: 0 };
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
  class Service {}
  return {
    ...real,
    inference: { STT: Service, LLM: Service, TTS: Service, TurnDetector: Service },
    voice: { ...real.voice, AgentSession: Session },
  };
});

const problem = (id: string) => ({
  id,
  title: `Title ${id}`,
  difficulty: "easy",
  functionName: "f",
  statement: "Do the thing.",
  notes: { insight: "i", pitfalls: ["a"], hintLadder: ["q1", "q2"], optimal: "O(n)" },
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

async function startCall() {
  call.problems = [problem("one"), problem("two")];
  const handlers = new Map<string, (reader: { readAll: () => Promise<string> }) => void>();
  const shutdown: (() => unknown)[] = [];
  const ctx = {
    room: {
      name: "room",
      remoteParticipants: new Map(),
      registerTextStreamHandler: (topic: string, handler: (reader: { readAll: () => Promise<string> }) => void) =>
        handlers.set(topic, handler),
    },
    connect: async () => undefined,
    shutdown() {},
    addShutdownCallback: (fn: () => unknown) => shutdown.push(fn),
  };
  const send = async (topic: string, payload: unknown) => {
    handlers.get(topic)!({ readAll: async () => JSON.stringify(payload) });
    await settle();
  };
  const { runMentor } = await import("../src/mentor/session.js");
  const joined = runMentor(ctx as never, "one");
  await vi.waitFor(() => expect(handlers.size).toBe(2));
  const session = call.session as voice.AgentSession;
  const reply = vi.spyOn(session, "generateReply");
  await send(TOPIC_EDITOR, { problemId: "one", code: "const old = 1;", cursorLine: 1 });
  await joined;
  await settle();
  const instructions = () => reply.mock.calls.map(([options]) => String(options?.instructions));
  const user = (state: voice.UserState) => (session as unknown as { _updateUserState(s: voice.UserState): void })._updateUserState(state);
  return {
    send,
    instructions,
    checkIns: () => instructions().filter((text) => text.includes("has not spoken or typed")).length,
    speaks: () => user("speaking"),
    stops: () => user("listening"),
    hears: (transcript: string) =>
      session.emit(voice.AgentSessionEventTypes.UserInputTranscribed, voice.createUserInputTranscribedEvent({ transcript, isFinal: true })),
    async wait(sec: number) {
      for (let i = 0; i < sec; i++) {
        const replies = reply.mock.calls.length;
        vi.advanceTimersByTime(1000);
        await new Promise((resolve) => setImmediate(resolve));
        if (reply.mock.calls.length > replies) await settle();
      }
    },
    async end() {
      await session.close();
      for (const fn of shutdown) await fn();
    },
  };
}

let c: Awaited<ReturnType<typeof startCall>>;

beforeEach(async () => {
  initializeLogger({ pretty: false, level: "silent" });
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  c = await startCall();
});
afterEach(async () => {
  await c.end();
  vi.useRealTimers();
});

it("checks in once with a silent learner", async () => {
  await c.wait(30);
  expect(c.checkIns()).toBe(0);
  await c.wait(150);
  expect(c.checkIns()).toBe(1);
});

it.each<[string, () => unknown]>([
  ["speaking", () => c.hears("I would use a map")],
  ["typing", () => c.send(TOPIC_EDITOR, { problemId: "one", code: "const old = 12;", cursorLine: 1 })],
  ["running tests", () => c.send(TOPIC_EVENT, { type: "tests_run", run: { passed: 1, total: 3, results: [] } })],
  ["opening a problem", () => c.send(TOPIC_EVENT, { type: "problem_opened", problemId: "two" })],
])("allows one more check-in after %s", async (_, act) => {
  await c.wait(60);
  expect(c.checkIns()).toBe(1);
  await act();
  await c.wait(150);
  expect(c.checkIns()).toBe(2);
});

it("does not check in again after a noise without words", async () => {
  await c.wait(60);
  c.speaks();
  c.hears(" ");
  c.stops();
  await c.wait(150);
  expect(c.checkIns()).toBe(1);
});

it("waits while the learner makes sound, and for a full quiet spell after it", async () => {
  await c.wait(20);
  c.speaks();
  await c.wait(60);
  expect(c.checkIns()).toBe(0);
  c.stops();
  await c.wait(30);
  expect(c.checkIns()).toBe(0);
  await c.wait(10);
  expect(c.checkIns()).toBe(1);
});

it("opens a new problem without the old code, even if an old snapshot comes late", async () => {
  await c.send(TOPIC_EVENT, { type: "problem_opened", problemId: "two" });
  const opening = c.instructions().at(-1)!;
  expect(opening).toContain("Title two");
  expect(opening).not.toContain("const old");
  await c.send(TOPIC_EDITOR, { problemId: "one", code: "const old = 1;", cursorLine: 1 });
  await c.wait(60);
  const checkIn = c.instructions().at(-1)!;
  expect(checkIn).toContain("has not spoken or typed");
  expect(checkIn).toContain("Title two");
  expect(checkIn).not.toContain("const old");
});

it("ignores a test run for a problem that is no longer open", async () => {
  await c.wait(60);
  expect(c.checkIns()).toBe(1);
  await c.send(TOPIC_EDITOR, { problemId: "two", code: "", cursorLine: 1 });
  await c.wait(60);
  expect(c.checkIns()).toBe(2);
  const before = c.instructions().length;
  await c.send(TOPIC_EVENT, { type: "tests_run", run: { passed: 3, total: 3, results: [], problemId: "one" } });
  expect(c.instructions()).toHaveLength(before);
  await c.wait(150);
  expect(c.checkIns()).toBe(2);
  c.hears("I am thinking");
  await c.wait(60);
  expect(c.instructions().at(-1)).toContain("Tests not run yet.");
});

it.each([
  ["the open problem", { problemId: "one" }],
  ["a page that sends no problem id", {}],
])("reacts to a test run from %s", async (_, id) => {
  await c.send(TOPIC_EVENT, { type: "tests_run", run: { passed: 3, total: 3, results: [], ...id } });
  expect(c.instructions().at(-1)).toContain("All 3 tests passed.");
});
