import { type JobContext, ServerOptions, cli, defineAgent, inference, llm, log, stt, voice } from "@livekit/agents";
import { fileURLToPath } from "node:url";
import { TransformStream } from "node:stream/web";
import { config } from "./config.js";
import { speakwiseApi } from "./api.js";
import { TranscriptUploader, WordBuffer, attachWords, toSegment, type RawWord } from "./transcript.js";

type SttOutput = stt.SpeechEvent | string;

/** The coach. Same as the default agent, but it also reads word timings and confidence from the speech-to-text stream. */
class CoachAgent extends voice.Agent {
  constructor(
    instructions: string,
    private readonly onFinalWords: (words: readonly RawWord[]) => void,
  ) {
    super({ instructions });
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
        // Beginners hear a slower voice.
        modelOptions: style.speechSpeed === 1 ? {} : { speed: style.speechSpeed },
      }),
      turnHandling: {
        turnDetection: new inference.TurnDetector(),
        // Beginners get longer to think mid-sentence before the coach replies.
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

    // When the call ends, save the last turns and ask the API to build the report.
    ctx.addShutdownCallback(async () => {
      await uploader.flush();
      try {
        await speakwiseApi.complete(sessionId);
        logger.info({ sessionId, segments: uploader.sent }, "report generated");
      } catch (err) {
        logger.warn({ err, sessionId }, "could not complete the session");
      }
    });

    // End the job as soon as the conversation closes (e.g. the user hangs up) so the report is ready quickly.
    session.on(voice.AgentSessionEventTypes.Close, () => ctx.shutdown("session closed"));

    await session.start({
      agent: new CoachAgent(brief.instructions, (words) => userWords.add(words)),
      room: ctx.room,
    });
    await ctx.connect();

    // Open with the scenario's fixed line so every call starts the same way.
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
