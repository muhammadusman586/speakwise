import { type JobContext, ServerOptions, cli, defineAgent, inference, llm, log, stt, voice } from "@livekit/agents";
import { fileURLToPath } from "node:url";
import { TransformStream } from "node:stream/web";
import { config } from "./config.js";
import { prepareCall } from "./continuation.js";
import { sessionWrites, speakwiseApi } from "./api.js";
import { TurnMerger, WordBuffer, toSegment, type RawWord } from "./transcript.js";
import { SilenceWatcher, hintSeenNote, nudgeAfterSec, nudgeInstructions } from "./nudge.js";
import { ParticipantKind, RoomEvent, type TextStreamReader } from "@livekit/rtc-node";

import { RPC_SHOW_HINT, TOPIC_CLOCK, TOPIC_END, TOPIC_EDITOR, TOPIC_EVENT } from "./bridge.js";
import { EditorState, IdleCheckIn, checkInInstructions, testRunInstructions, type TestRun } from "./editor.js";
import { codingTools } from "./coding-tools.js";
import { runMentor } from "./mentor/session.js";
import { RejoinWindow } from "./rejoin.js";
import { questionToRepeat, slowSpeed, speak } from "./repeat.js";
import { wrapUpAtSec, wrapUpInstructions } from "./drill.js";

type SttOutput = stt.SpeechEvent | string;

class CoachAgent extends voice.Agent {
  constructor(
    instructions: string,
    private readonly onFinalWords: (words: readonly RawWord[]) => void,
    private readonly liveContext: () => string | null = () => null,
    tools?: ReturnType<typeof codingTools>,
    chatCtx?: llm.ChatContext,
  ) {
    super({ instructions, tools, chatCtx });
  }

  /** Private notes for the next reply only (for example, a hint the learner just read), so history stays clean. */
  readonly pendingNotes: string[] = [];

  override async onUserTurnCompleted(turnCtx: llm.ChatContext) {
    // Fresh each turn (for example the candidate's code), so the history stays small.
    const live = this.liveContext();
    if (live) turnCtx.addMessage({ role: "system", content: live });
    for (const content of this.pendingNotes.splice(0)) turnCtx.addMessage({ role: "system", content });
  }

  override async sttNode(...args: Parameters<voice.Agent["sttNode"]>) {
    const events = await voice.Agent.default.sttNode(this, ...args);
    if (!events) return null;
    const onFinalWords = this.onFinalWords;
    return events.pipeThrough(
      new TransformStream<SttOutput, SttOutput>({
        transform(ev, controller) {
          if (typeof ev !== "string" && ev.type === stt.SpeechEventType.FINAL_TRANSCRIPT) {
            const words = ev.alternatives?.[0]?.words;
            if (words?.length) onFinalWords(words);
          }
          controller.enqueue(ev);
        },
      }),
    ) as Awaited<ReturnType<voice.Agent["sttNode"]>>;
  }
}

/** Must match AGENT_NAME in the API's token code, which dispatches this agent into each practice room. */
export const AGENT_NAME = "speakwise-coach";

export default defineAgent({
  entry: async (ctx: JobContext) => {
    const meta = JSON.parse(ctx.job.metadata || "{}") as { sessionId?: string; mode?: string; problemId?: string; userId?: string };
    if (meta.mode === "mentor") return runMentor(ctx, meta.problemId, meta.userId);
    const { sessionId } = meta;
    const logger = log().child({ room: ctx.room.name, sessionId });
    if (!sessionId) {
      logger.error("job has no sessionId in its metadata; leaving");
      return;
    }

    const { brief, callStartMs, messages } = prepareCall(await speakwiseApi.brief(sessionId), Date.now());
    const style = brief.voice ?? { speechSpeed: 1, minEndpointingDelayMs: 500, maxEndpointingDelayMs: 3000 };
    logger.info({ scenario: brief.scenario.id, englishLevel: brief.englishLevel, style }, "starting practice call");

    const coachVoice = (speed: number) =>
      new inference.TTS({
        model: "cartesia/sonic-3",
        voice: "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc",
        modelOptions: speed === 1 ? {} : { speed },
      });
    const slowVoice = coachVoice(slowSpeed(style.speechSpeed));
    ctx.addShutdownCallback(() => slowVoice.close());

    const session = new voice.AgentSession({
      stt: new inference.STT({ model: "assemblyai/assemblyai-stt-3-7-realtime-agent", language: "en" }),
      llm: new inference.LLM({ model: "openai/gpt-4.1-mini" }),
      tts: coachVoice(style.speechSpeed),
      turnHandling: {
        turnDetection: new inference.TurnDetector(),
        endpointing: { minDelay: style.minEndpointingDelayMs, maxDelay: style.maxEndpointingDelayMs },
      },
    });

    const userWords = new WordBuffer();
    const { uploader, finish } = sessionWrites(sessionId, callStartMs, brief.transcriptSegments, (operation, status) =>
      logger.warn({ operation, status }, "session write failed"),
    );

    const turns = new TurnMerger((segment) => uploader.push(segment));

    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => {
      if (!(ev.item instanceof llm.ChatMessage)) return;
      const segment = toSegment(
        {
          role: ev.item.role,
          text: ev.item.textContent,
          startedSpeakingAt: ev.item.metrics?.startedSpeakingAt,
          stoppedSpeakingAt: ev.item.metrics?.stoppedSpeakingAt,
          createdAt: ev.item.createdAt,
        },
        callStartMs,
      );
      if (!segment) return;
      turns.push(segment, segment.speaker === "user" ? userWords.take() : []);
    });

    await speakwiseApi.start(sessionId);
    const rejoin = new RejoinWindow(() => ctx.shutdown("practice ended"));
    ctx.addShutdownCallback(async () => {
      rejoin.dispose();
      turns.flush();
      if (await finish()) logger.info({ segments: uploader.sent, failed: uploader.failed }, "session completed");
    });

    session.on(voice.AgentSessionEventTypes.Close, () => ctx.shutdown("session closed"));

    /** Call a method in the learner's browser (hint card, editor). */
    async function callBrowser(method: string, payload: unknown, timeoutMs = 15_000): Promise<string> {
      const learner = [...ctx.room.remoteParticipants.values()].find((p) => p.kind !== ParticipantKind.AGENT);
      if (!ctx.room.localParticipant || !learner) throw new Error("the learner is not in the room");
      return ctx.room.localParticipant.performRpc({
        destinationIdentity: learner.identity,
        method,
        payload: JSON.stringify(payload),
        responseTimeout: timeoutMs,
      });
    }

    // Technical interview: the interviewer sees the editor and can point at lines and run tests.
    const editor = brief.problem ? new EditorState(brief.problem.title) : null;
    const idle = editor ? new IdleCheckIn() : null;
    const chatCtx = new llm.ChatContext();
    for (const message of messages) chatCtx.addMessage(message);
    const coach = new CoachAgent(
      brief.instructions,
      (words) => userWords.add(words),
      () => editor?.contextBlock() ?? null,
      editor ? codingTools(editor, callBrowser) : undefined,
      chatCtx,
    );
    const canHelp = brief.scenario.id !== "placement";
    // Reading a problem takes longer than answering a question, so wait longer before stepping in.
    const silence = new SilenceWatcher(nudgeAfterSec(brief.englishLevel) + (editor ? 15 : 0));

    session.on(voice.AgentSessionEventTypes.UserStateChanged, (ev) => {
      if (ev.newState === "speaking" || ev.oldState === "speaking") {
        silence.learnerMadeSound();
        idle?.activity();
      }
    });
    session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (ev) => {
      if (ev.transcript.trim()) silence.learnerSpoke();
    });
    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => {
      if (ev.item instanceof llm.ChatMessage && ev.item.role === "user" && ev.item.textContent?.trim()) silence.learnerAnswered();
    });
    session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev) => {
      if (ev.newState === "speaking") silence.coachStartedSpeaking();
      else if (ev.oldState === "speaking") {
        silence.coachFinishedSpeaking();
        idle?.interviewerSpoke();
      }
    });

    if (editor) {
      ctx.room.registerTextStreamHandler(TOPIC_EDITOR, (reader: TextStreamReader) => {
        void (async () => {
          try {
            const { code, cursorLine } = JSON.parse(await reader.readAll()) as { code?: string; cursorLine?: number };
            if (typeof code === "string" && editor.update(code, cursorLine ?? 1)) {
              // Typing is working, not freezing.
              silence.learnerSpoke();
              idle?.activity();
            }
          } catch (err) {
            logger.warn({ err }, "bad editor update from the browser");
          }
        })();
      });
    }

    // The learner's browser tells the coach what is on their screen.
    ctx.room.registerTextStreamHandler(TOPIC_EVENT, (reader: TextStreamReader) => {
      void (async () => {
        try {
          const event = JSON.parse(await reader.readAll()) as { type?: string; starter?: string; run?: TestRun };
          if (event.type === "end") rejoin.end();
          else if (event.type === "clock") void sendClock();
          else if (event.type === "hint_shown" && event.starter) {
            silence.learnerAskedForHint();
            coach.pendingNotes.push(hintSeenNote(event.starter));
          } else if (event.type === "repeat_slowly" && canHelp) {
            const spoken = coach.chatCtx.items.flatMap((m) => (m instanceof llm.ChatMessage ? [{ role: m.role, text: m.textContent ?? "" }] : []));
            const question = questionToRepeat(spoken);
            if (!question) return;
            silence.learnerAskedForHint();
            session.interrupt();
            session.say(question, { audio: speak(slowVoice, question) });
          } else if (event.type === "tests_run" && event.run && editor) {
            editor.lastRun = event.run;
            idle?.activity();
            // Only runs the candidate started arrive here; the interviewer's own runs return through the tool.
            if (session.userState !== "speaking") session.generateReply({ instructions: testRunInstructions(event.run) });
          }
        } catch (err) {
          logger.warn({ err }, "bad event from the browser");
        }
      })();
    });

    /** Ask the learner's browser to show a hint card; returns its starter, or null if it can't. */
    async function showHintOnScreen(): Promise<string | null> {
      try {
        const raw = await callBrowser(RPC_SHOW_HINT, { reason: "silence" });
        return (JSON.parse(raw) as { starter?: string | null }).starter ?? null;
      } catch (err) {
        logger.info({ err }, "could not show a hint on screen; nudging by voice only");
        return null;
      }
    }

    let nudging = false;
    const canSpeakNow = () => !rejoin.away && !nudging && session.agentState === "listening" && session.userState !== "speaking";
    const watcher = setInterval(() => {
      const idleSec = idle?.check(canSpeakNow()) ?? null;
      if (idleSec !== null) {
        logger.info({ idleSec }, "candidate idle while coding; checking in");
        silence.learnerAskedForHint();
        session.generateReply({ instructions: checkInInstructions(idleSec) });
        return;
      }
      const silentSec = silence.check(canSpeakNow());
      if (silentSec === null) return;
      const { quietSince } = silence;
      nudging = true;
      logger.info({ silentSec, nudge: silence.nudgesUsed }, "learner went quiet; nudging");
      void showHintOnScreen()
        .then((starter) => {
          // They may have started talking while the hint loaded.
          if (rejoin.away || session.userState === "speaking" || session.agentState !== "listening" || silence.quietSince !== quietSince) return;
          session.generateReply({ instructions: nudgeInstructions(silentSec, starter) });
        })
        .finally(() => (nudging = false));
    }, 1_000);
    ctx.addShutdownCallback(async () => clearInterval(watcher));
    if (!canHelp) clearInterval(watcher);

    // Tell the browser where call time 0 is, so its recording lines up with the transcript.
    const sendClock = () =>
      ctx.room.localParticipant
        ?.sendText(JSON.stringify({ sinceStartMs: Date.now() - callStartMs }), { topic: TOPIC_CLOCK })
        .catch((err: unknown) => logger.info({ err }, "could not send the call clock"));
    ctx.room.on(RoomEvent.ParticipantDisconnected, (p) => {
      if (p.kind === ParticipantKind.AGENT) return;
      rejoin.leave();
      turns.flush();
      void speakwiseApi
        .status(sessionId)
        .then(({ status }) => {
          if (status === "ending") rejoin.end();
        })
        .catch((err: unknown) => logger.warn({ err }, "could not check whether the learner hung up"));
    });
    ctx.room.on(RoomEvent.ParticipantConnected, (p) => {
      if (p.kind === ParticipantKind.AGENT) return;
      rejoin.join();
      void sendClock();
    });

    rejoin.leave();
    await session.start({ agent: coach, room: ctx.room, record: false, inputOptions: { closeOnDisconnect: false } });
    await ctx.connect();
    void sendClock();
    if ([...ctx.room.remoteParticipants.values()].some((p) => p.kind !== ParticipantKind.AGENT)) rejoin.join();
    session.say(brief.openingLine);

    if (brief.timeLimitSec) {
      const endCall = async (reason: string) => {
        await ctx.room.localParticipant?.sendText(JSON.stringify({ reason }), { topic: TOPIC_END }).catch((err: unknown) => logger.info({ err }, "could not end the call"));
        rejoin.end();
      };
      const wrapAtMs = callStartMs + wrapUpAtSec(brief.timeLimitSec) * 1000;
      const wrapTimer = setTimeout(() => {
        void (async () => {
          clearInterval(watcher);
          if (rejoin.away) return rejoin.end();
          // Let them finish the sentence they are in, briefly.
          for (let i = 0; i < 15 && session.userState === "speaking"; i++) await new Promise((r) => setTimeout(r, 1000));
          logger.info("time is up; wrapping up the drill");
          session.interrupt();
          try {
            await session.generateReply({ instructions: wrapUpInstructions(brief.focus), allowInterruptions: false }).waitForPlayout();
          } catch (err) {
            logger.warn({ err }, "wrap-up did not play");
          }
          await endCall("time_up");
        })();
      }, Math.max(0, wrapAtMs - Date.now()));
      // If the wrap-up stalls, end anyway.
      const hardStop = setTimeout(() => void endCall("time_up"), Math.max(0, wrapAtMs - Date.now()) + 45_000);
      ctx.addShutdownCallback(async () => {
        clearTimeout(wrapTimer);
        clearTimeout(hardStop);
      });
    }
  },
});

cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: AGENT_NAME,
    apiKey: config.LIVEKIT_API_KEY,
    apiSecret: config.LIVEKIT_API_SECRET,
    wsURL: config.LIVEKIT_URL,
  }),
);
