import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { AccessToken } from "livekit-server-sdk";
import { config } from "../../config.js";

/** Name the voice agent registers with. The token asks LiveKit to send this agent into the room. */
export const AGENT_NAME = "speakwise-coach";

/** Creates a short-lived token that lets the browser join the practice call room and dispatches the coach agent. */
export async function createRoomToken(opts: {
  roomName: string;
  identity: string;
  name?: string;
  metadata?: object;
  agentMetadata?: object;
}) {
  const at = new AccessToken(config.LIVEKIT_API_KEY, config.LIVEKIT_API_SECRET, {
    identity: opts.identity,
    name: opts.name,
    ttl: "15m",
    metadata: opts.metadata ? JSON.stringify(opts.metadata) : undefined,
  });
  at.addGrant({ roomJoin: true, room: opts.roomName, canPublish: true, canSubscribe: true, canPublishData: true });
  if (opts.agentMetadata) {
    at.roomConfig = new RoomConfiguration({
      agents: [new RoomAgentDispatch({ agentName: AGENT_NAME, metadata: JSON.stringify(opts.agentMetadata) })],
    });
  }
  return at.toJwt();
}
