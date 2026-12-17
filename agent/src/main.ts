import { type JobContext, ServerOptions, cli, defineAgent, inference, llm, log, stt, voice } from "@livekit/agents";
import { fileURLToPath } from "node:url";
import { TransformStream } from "node:stream/web";
import { config } from "./config.js";
import { speakwiseApi } from "./api.js";
import { TranscriptUploader, WordBuffer, attachWords, toSegment, type RawWord } from "./transcript.js";
import { SilenceWatcher, hintSeenNote, nudgeAfterSec, nudgeInstructions } from "./nudge.js";
import { ParticipantKind, type TextStreamReader } from "@livekit/rtc-node";

import { RPC_SHOW_HINT, TOPIC_EVENT } from "./bridge.js";

type SttOutput = stt.SpeechEvent | string;

class CoachAgent extends voice.Agent {
  constructor(
    instructions: string,
    private readonly onFinalWords: (words: readonly RawWord[]) => void,
  ) {
    super({ instructions });
  }

  /** Private notes for the next reply only (for example, a hint the learner just read), so history stays clean. */
  readonly pendingNotes: string[] = [];

  override async onUserTurnCompleted(turnCtx: llm.ChatContext) {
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
    const logger = log().child({ room: ctx.room.name });
    const { sessionId } = JSON.parse(ctx.job.metadata || "{}") as { sessionId?: string };
    if (!sessionId) {
      logger.error("job has no sessionId in its metadata; leaving");
      return;
    }

    const brief = await speakwiseApi.brief(sessionId);
    const style = brief.voice ?? { speechSpeed: 1, minEndpointingDelayMs: 500, maxEndpointingDelayMs: 3000 };
    logger.info({ sessionId, scenario: brief.scenario.id, englishLevel: brief.englishLevel, style }, "starting practice call");

    const session = new voice.AgentSession({
      stt: new inference.STT({ model: "assemblyai/assemblyai-stt-3-7-realtime-agent", language: "en" }),
      llm: new inference.LLM({ model: "openai/gpt-4.1-mini" }),
      tts: new inference.TTS({
        model: "cartesia/sonic-3",
        voice: "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc",
        modelOptions: style.speechSpeed === 1 ? {} : { speed: style.speechSpeed },
      }),
      turnHandling: {
        turnDetection: new inference.TurnDetector(),
        endpointing: { minDelay: style.minEndpointingDelayMs, maxDelay: style.maxEndpointingDelayMs },
      },
    });

    const callStartMs = Date.now();
    const userWords = new WordBuffer();
    const uploader = new TranscriptUploader(
      (segments) => speakwiseApi.appendTranscript(sessionId, segments),
      (err) => logger.warn({ err }, "could not save a transcript segment"),
    );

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
      uploader.push(segment.speaker === "user" ? attachWords(segment, userWords.take()) : segment);
    });

    ctx.addShutdownCallback(async () => {
      await uploader.flush();
      try {
        await speakwiseApi.complete(sessionId);
        logger.info({ sessionId, segments: uploader.sent }, "report generated");
      } catch (err) {
        logger.warn({ err, sessionId }, "could not complete the session");
      }
    });

    session.on(voice.AgentSessionEventTypes.Close, () => ctx.shutdown("session closed"));

    const coach = new CoachAgent(brief.instructions, (words) => userWords.add(words));
    const canHelp = brief.scenario.id !== "placement";
    const silence = new SilenceWatcher(nudgeAfterSec(brief.englishLevel));

    session.on(voice.AgentSessionEventTypes.UserStateChanged, (ev) => {
      if (ev.newState === "speaking") silence.learnerSpoke();
    });
    session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev) => {
      if (ev.newState === "speaking") silence.coachStartedSpeaking();
      else if (ev.oldState === "speaking") silence.coachFinishedSpeaking();
    });

    // The learner's browser tells the coach what is on their screen.
    ctx.room.registerTextStreamHandler(TOPIC_EVENT, (reader: TextStreamReader) => {
      void (async () => {
        try {
          const event = JSON.parse(await reader.readAll()) as { type?: string; starter?: string };
          if (event.type === "hint_shown" && event.starter) {
            silence.learnerAskedForHint();
            coach.pendingNotes.push(hintSeenNote(event.starter));
          }
        } catch (err) {
          logger.warn({ err }, "bad event from the browser");
        }
      })();
    });

    /** Ask the learner's browser to show a hint card; returns its starter, or null if it can't. */
    async function showHintOnScreen(): Promise<string | null> {
      const learner = [...ctx.room.remoteParticipants.values()].find((p) => p.kind !== ParticipantKind.AGENT);
      if (!ctx.room.localParticipant || !learner) return null;
      try {
        const raw = await ctx.room.localParticipant.performRpc({
          destinationIdentity: learner.identity,
          method: RPC_SHOW_HINT,
          payload: JSON.stringify({ reason: "silence" }),
          responseTimeout: 15_000,
        });
        return (JSON.parse(raw) as { starter?: string | null }).starter ?? null;
      } catch (err) {
        logger.info({ err }, "could not show a hint on screen; nudging by voice only");
        return null;
      }
    }

    let nudging = false;
    const canSpeakNow = () => !nudging && session.agentState === "listening" && session.userState !== "speaking";
    const watcher = setInterval(() => {
      const silentSec = silence.check(canSpeakNow());
      if (silentSec === null) return;
      nudging = true;
      logger.info({ silentSec, nudge: silence.nudgesUsed }, "learner went quiet; nudging");
      void showHintOnScreen()
        .then((starter) => {
          // They may have started talking while the hint loaded.
          if (session.userState === "speaking") return;
          session.generateReply({ instructions: nudgeInstructions(silentSec, starter) });
        })
        .finally(() => (nudging = false));
    }, 1_000);
    ctx.addShutdownCallback(async () => clearInterval(watcher));
    if (!canHelp) clearInterval(watcher);

    await session.start({ agent: coach, room: ctx.room });
    await ctx.connect();

    session.say(brief.openingLine);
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
