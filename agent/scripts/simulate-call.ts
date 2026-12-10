/**
 * Joins a practice room as a fake user, plays a WAV answer into the call and leaves,
 * so the whole voice pipeline can be tested without a microphone.
 * Usage: pnpm tsx scripts/simulate-call.ts <sessionId> <answer.wav>
 */
import { readFileSync } from "node:fs";
import { AudioFrame, AudioSource, LocalAudioTrack, Room, RoomEvent, TrackPublishOptions, TrackSource } from "@livekit/rtc-node";
import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { config } from "../src/config.js";

const [sessionId, wavPath] = process.argv.slice(2);
if (!sessionId || !wavPath) throw new Error("usage: simulate-call.ts <sessionId> <answer.wav>");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

const at = new AccessToken(config.LIVEKIT_API_KEY, config.LIVEKIT_API_SECRET, { identity: "sim-user", ttl: "10m" });
at.addGrant({ roomJoin: true, room: `practice-${sessionId}`, canPublish: true, canSubscribe: true });
at.roomConfig = new RoomConfiguration({ agents: [new RoomAgentDispatch({ agentName: "speakwise-coach", metadata: JSON.stringify({ sessionId }) })] });

const room = new Room();
room.on(RoomEvent.ParticipantConnected, (p) => log("joined:", p.identity));
room.on(RoomEvent.TrackSubscribed, (_t, _p, participant) => log("hearing audio from", participant.identity));
room.registerTextStreamHandler("lk.transcription", async (reader, info) => {
  const text = await reader.readAll();
  if (text.trim()) log(`${info.identity === "sim-user" ? "USER" : "AGENT"}:`, text);
});
await room.connect(config.LIVEKIT_URL, await at.toJwt(), { autoSubscribe: true, dynacast: false });
log("connected to", room.name);

// Publish a mic track fed from the WAV file (16-bit mono PCM, 48 kHz).
const wav = readFileSync(wavPath);
const dataStart = wav.indexOf("data") + 8;
const pcm = new Int16Array(wav.buffer.slice(wav.byteOffset + dataStart, wav.byteOffset + wav.length - ((wav.length - dataStart) % 2)));
const RATE = 48000, CHUNK = RATE / 100; // 10 ms frames
const source = new AudioSource(RATE, 1);
const track = LocalAudioTrack.createAudioTrack("mic", source);
const opts = new TrackPublishOptions();
opts.source = TrackSource.SOURCE_MICROPHONE;
await room.localParticipant!.publishTrack(track, opts);

const silence = async (sec: number) => {
  for (let i = 0; i < sec * 100; i++) await source.captureFrame(new AudioFrame(new Int16Array(CHUNK), RATE, 1, CHUNK));
};

log("waiting for the AI to greet…");
await silence(12);
log("speaking the answer…");
for (let i = 0; i + CHUNK <= pcm.length; i += CHUNK) await source.captureFrame(new AudioFrame(pcm.slice(i, i + CHUNK), RATE, 1, CHUNK));
log("done speaking; waiting for the reply…");
await silence(14);
await room.disconnect();
log("left the call");
await sleep(500);
process.exit(0);
