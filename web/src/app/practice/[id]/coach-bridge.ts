/**
 * How the call page and the voice coach talk to each other, besides voice.
 * Keep in sync with agent/src/bridge.ts.
 */
import { useEffect, useRef } from "react";
import type { Room } from "livekit-client";
import type { TestRun } from "@/lib/api";

/** Browser → coach events, such as "the learner opened a hint". */
export const TOPIC_EVENT = "speakwise.event";
/** Coach → browser: show a hint card now and return its sentence starter. */
export const RPC_SHOW_HINT = "speakwise.showHint";

export type CoachEvent =
  | { type: "end" | "clock" | "repeat_slowly" }
  | { type: "hint_shown"; starter: string }
  | { type: "tests_run"; run: TestRun & { problemId?: string } }
  | { type: "problem_opened"; problemId: string };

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

/** Browser → coach: the learner's code and cursor (technical interview). */
export const TOPIC_EDITOR = "speakwise.editor";
/** Coach → browser: highlight a line with a short note. */
export const RPC_HIGHLIGHT_LINE = "speakwise.highlightLine";
/** Coach → browser: run the tests and return the results. */
export const RPC_RUN_TESTS = "speakwise.runTests";

export function sendEditorState(room: Room, code: string, cursorLine: number) {
  return room.localParticipant.sendText(JSON.stringify({ code, cursorLine }), { topic: TOPIC_EDITOR }).catch(() => undefined);
}

/** Lets the interviewer point at a line and run the tests. */
export function useCoachEditorRequests(
  room: Room,
  handlers: { highlight: (line: number, note: string) => void; runTests: () => Promise<unknown> },
) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    room.registerRpcMethod(RPC_HIGHLIGHT_LINE, async ({ payload }) => {
      const { line, note } = JSON.parse(payload) as { line: number; note?: string };
      latest.current.highlight(line, note ?? "");
      return "ok";
    });
    room.registerRpcMethod(RPC_RUN_TESTS, async () => JSON.stringify(await latest.current.runTests()));
    return () => {
      room.unregisterRpcMethod(RPC_HIGHLIGHT_LINE);
      room.unregisterRpcMethod(RPC_RUN_TESTS);
    };
  }, [room]);
}

/** Coach → browser (code mentor): show one line as a suggestion accepted with Tab. */
export const RPC_SUGGEST_LINE = "speakwise.suggestLine";
/** Coach → browser (code mentor): open another problem. */
export const RPC_OPEN_PROBLEM = "speakwise.openProblem";

/** Coach → browser: `{ sinceStartMs }`, how long ago call time 0 was. Lines the recording up with the transcript. */
export const TOPIC_CLOCK = "speakwise.clock";

/** Coach → browser: the call is over (a timed drill ran out). End it and open the report. */
export const TOPIC_END = "speakwise.end";

/**
 * Leaving a call while the coach is mid-sentence aborts its live caption stream, and
 * the captions hook lets that rejection go unhandled ("Room disconnected in the middle
 * of receiving data"). It is expected when hanging up, so swallow exactly that error.
 * Capture phase, so it runs before the dev overlay's listener.
 */
export function useIgnoreStreamAbortOnLeave() {
  useEffect(() => {
    const onRejection = (ev: PromiseRejectionEvent) => {
      const r = ev.reason as { name?: string; message?: string } | undefined;
      if (r?.name === "DataStreamError" && /disconnected in the middle/i.test(r.message ?? "")) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    };
    window.addEventListener("unhandledrejection", onRejection, { capture: true });
    return () => window.removeEventListener("unhandledrejection", onRejection, { capture: true });
  }, []);
}
