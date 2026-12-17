/**
 * How the call page and the voice coach talk to each other, besides voice.
 * Keep in sync with agent/src/bridge.ts.
 */
import { useEffect, useRef } from "react";
import type { Room } from "livekit-client";

/** Browser → coach events, such as "the learner opened a hint". */
export const TOPIC_EVENT = "speakwise.event";
/** Coach → browser: show a hint card now and return its sentence starter. */
export const RPC_SHOW_HINT = "speakwise.showHint";

export type CoachEvent = { type: "hint_shown"; starter: string };

export function sendCoachEvent(room: Room, event: CoachEvent) {
  return room.localParticipant.sendText(JSON.stringify(event), { topic: TOPIC_EVENT }).catch(() => undefined);
}

/** Lets the coach put a hint on screen when the learner goes quiet. */
export function useCoachHintRequests(room: Room, showHint: () => Promise<string | null>) {
  const latest = useRef(showHint);
  useEffect(() => {
    latest.current = showHint;
  });
  useEffect(() => {
    room.registerRpcMethod(RPC_SHOW_HINT, async () => JSON.stringify({ starter: await latest.current() }));
    return () => room.unregisterRpcMethod(RPC_SHOW_HINT);
  }, [room]);
}
