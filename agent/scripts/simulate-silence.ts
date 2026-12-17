/**
 * Joins a practice room as a learner who never answers, to check the coach steps in:
 * it should ask the browser to show a hint (RPC) and then say the starter out loud.
 * Usage: pnpm tsx scripts/simulate-silence.ts <sessionId>
 */
import { AudioFrame, AudioSource, LocalAudioTrack, Room, RoomEvent, TrackPublishOptions, TrackSource } from "@livekit/rtc-node";
import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { config } from "../src/config.js";
import { RPC_SHOW_HINT } from "../src/bridge.js";

const [sessionId] = process.argv.slice(2);
if (!sessionId) throw new Error("usage: simulate-silence.ts <sessionId>");
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

const at = new AccessToken(config.LIVEKIT_API_KEY, config.LIVEKIT_API_SECRET, { identity: "sim-user", ttl: "10m" });
at.addGrant({ roomJoin: true, room: `practice-${sessionId}`, canPublish: true, canSubscribe: true });
at.roomConfig = new RoomConfiguration({ agents: [new RoomAgentDispatch({ agentName: "speakwise-coach", metadata: JSON.stringify({ sessionId }) })] });

const room = new Room();
room.on(RoomEvent.ParticipantConnected, (p) => log("joined:", p.identity));
room.registerTextStreamHandler("lk.transcription", async (reader, info) => {
  const text = await reader.readAll();
  if (text.trim()) log(`${info.identity === "sim-user" ? "USER" : "COACH"}:`, text);
});
let hintRequests = 0;
await room.connect(config.LIVEKIT_URL, await at.toJwt(), { autoSubscribe: true, dynacast: false });
room.localParticipant!.registerRpcMethod(RPC_SHOW_HINT, async (data) => {
  hintRequests++;
  log("coach asked the screen for a hint:", data.payload);
  return JSON.stringify({ starter: "One project I'm proud of is" });
});
log("connected; staying silent");

const RATE = 48000, CHUNK = RATE / 100;
const source = new AudioSource(RATE, 1);
const opts = new TrackPublishOptions();
opts.source = TrackSource.SOURCE_MICROPHONE;
await room.localParticipant!.publishTrack(LocalAudioTrack.createAudioTrack("mic", source), opts);
for (let i = 0; i < 45 * 100; i++) await source.captureFrame(new AudioFrame(new Int16Array(CHUNK), RATE, 1, CHUNK));

await room.disconnect();
log(`left; hint requests from coach: ${hintRequests}`);
process.exit(hintRequests > 0 ? 0 : 1);
