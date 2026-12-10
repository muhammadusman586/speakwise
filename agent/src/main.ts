import { type JobContext, ServerOptions, cli, defineAgent, inference, llm, log, voice } from "@livekit/agents";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import { speakwiseApi } from "./api.js";
import { TranscriptUploader, toSegment } from "./transcript.js";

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
    logger.info({ sessionId, scenario: brief.scenario.id }, "starting practice call");

    const session = new voice.AgentSession({
      stt: new inference.STT({ model: "assemblyai/assemblyai-stt-3-7-realtime-agent", language: "en" }),
      llm: new inference.LLM({ model: "openai/gpt-4.1-mini" }),
      tts: new inference.TTS({ model: "cartesia/sonic-3", voice: "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc" }),
      turnHandling: { turnDetection: new inference.TurnDetector() },
    });

    const callStartMs = Date.now();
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
      if (segment) uploader.push(segment);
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
      agent: new voice.Agent({ instructions: brief.instructions }),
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
