/**
 * The code mentor call: a voice mentor beside the learner's editor. It sees their
 * code on every turn, can point at a line, suggest one line, run the tests and
 * switch problems, and checks in when they go quiet. No report is made.
 */
import { type JobContext, inference, llm, log, voice } from "@livekit/agents";
import { ParticipantKind, type TextStreamReader } from "@livekit/rtc-node";
import { speakwiseApi } from "../api.js";
import { TOPIC_EDITOR, TOPIC_EVENT } from "../bridge.js";
import { type AttemptStats, type MentorRun, MentorState, greetingInstructions, idleNudgeInstructions, mentorInstructions, problemOpenedInstructions, testRunReply } from "./state.js";
import { mentorTools } from "./tools.js";

export class MentorAgent extends voice.Agent {
  constructor(readonly state: MentorState, tools: ReturnType<typeof mentorTools>) {
    super({ instructions: mentorInstructions(state.problems), tools });
  }

  override async onUserTurnCompleted(turnCtx: llm.ChatContext) {
    // The editor for this turn only, so the history stays small.
    this.state.activity();
    turnCtx.addMessage({ role: "system", content: this.state.contextBlock() });
  }
}

export async function runMentor(ctx: JobContext, problemId?: string, userId?: string) {
  const logger = log().child({ room: ctx.room.name, mode: "mentor" });
  const { problems } = await speakwiseApi.mentorProblems();
  const state = new MentorState(problems, problemId);
  logger.info({ problemId: state.problemId }, "starting code mentor call");

  // Progress: what they did before shapes the help, and each problem worked on is saved.
  if (userId) {
    try {
      state.history = (await speakwiseApi.mentorHistory(userId)).briefs;
    } catch (err) {
      logger.warn({ err }, "could not load the learner's mentor history");
    }
  }
  const saving = new Set<Promise<unknown>>();
  const saveAttempt = (stats: AttemptStats | null) => {
    if (!userId || !stats) return;
    const p = speakwiseApi
      .saveMentorAttempt({ userId, ...stats })
      .catch((err) => logger.warn({ err, problemId: stats.problemId }, "could not save the mentor attempt"))
      .finally(() => saving.delete(p));
    saving.add(p);
  };
  state.onAttemptDone = saveAttempt;
  ctx.addShutdownCallback(async () => {
    saveAttempt(state.takeAttempt());
    await Promise.allSettled([...saving]);
  });

  const session = new voice.AgentSession({
    stt: new inference.STT({ model: "assemblyai/assemblyai-stt-3-7-realtime-agent", language: "en" }),
    llm: new inference.LLM({ model: "openai/gpt-4.1-mini" }),
    tts: new inference.TTS({ model: "cartesia/sonic-3", voice: "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc" }),
    turnHandling: {
      turnDetection: new inference.TurnDetector(),
      // Thinking about code takes longer than chatting, so wait a bit more before replying.
      endpointing: { minDelay: 700, maxDelay: 4000 },
    },
  });
  session.on(voice.AgentSessionEventTypes.Close, () => ctx.shutdown("session closed"));

  async function callBrowser(method: string, payload: unknown, timeoutMs = 8_000): Promise<string> {
    const learner = [...ctx.room.remoteParticipants.values()].find((p) => p.kind !== ParticipantKind.AGENT);
    if (!ctx.room.localParticipant || !learner) throw new Error("the learner is not in the room");
    return ctx.room.localParticipant.performRpc({ destinationIdentity: learner.identity, method, payload: JSON.stringify(payload), responseTimeout: timeoutMs });
  }

  const mentor = new MentorAgent(state, mentorTools(state, callBrowser));
  const canSpeakNow = () => session.agentState === "listening" && session.userState !== "speaking";

  ctx.room.registerTextStreamHandler(TOPIC_EDITOR, (reader: TextStreamReader) => {
    void (async () => {
      try {
        state.updateEditor(JSON.parse(await reader.readAll()) as { problemId?: string; code?: string; cursorLine?: number });
      } catch (err) {
        logger.warn({ err }, "bad editor update from the browser");
      }
    })();
  });

  // Only actions the learner started arrive here; the mentor's own actions return through its tools.
  ctx.room.registerTextStreamHandler(TOPIC_EVENT, (reader: TextStreamReader) => {
    void (async () => {
      try {
        const event = JSON.parse(await reader.readAll()) as { type?: string; run?: MentorRun; problemId?: string };
        if (event.type === "tests_run" && event.run && !state.recordRun(event.run)) return;
        state.activity();
        if (event.type === "tests_run" && event.run) {
          if (canSpeakNow()) session.generateReply({ instructions: `${testRunReply(event.run)}\n\n${state.contextBlock()}` });
        } else if (event.type === "problem_opened" && event.problemId) {
          // Editor snapshots may already have switched it, so always greet the new problem.
          state.switchProblem(event.problemId);
          if (session.userState !== "speaking") {
            session.interrupt();
            session.generateReply({ instructions: problemOpenedInstructions(state) });
          }
        }
      } catch (err) {
        logger.warn({ err }, "bad event from the browser");
      }
    })();
  });

  session.on(voice.AgentSessionEventTypes.UserStateChanged, (ev) => {
    if (ev.newState === "speaking" || ev.oldState === "speaking") state.restartIdleClock();
  });
  session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (ev) => {
    if (ev.transcript.trim()) state.activity();
  });
  session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev) => {
    if (ev.newState === "speaking" || ev.oldState === "speaking") state.restartIdleClock();
  });

  const watcher = setInterval(() => {
    const idleSec = state.idleNudgeDue(canSpeakNow());
    if (idleSec === null) return;
    logger.info({ idleSec, nudge: state.nudgesThisProblem }, "learner idle; checking in");
    session.generateReply({ instructions: idleNudgeInstructions(idleSec, state) });
  }, 3_000);
  ctx.addShutdownCallback(async () => clearInterval(watcher));

  await session.start({ agent: mentor, room: ctx.room, record: false });
  await ctx.connect();

  // Give the browser a moment to send its first editor snapshot, so the greeting can react to it.
  for (let i = 0; i < 20 && !state.hasEditor; i++) await new Promise((r) => setTimeout(r, 100));
  state.activity();
  session.generateReply({ instructions: greetingInstructions(state) });
}
