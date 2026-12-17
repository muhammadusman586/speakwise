import { llm } from "@livekit/agents";
import { z } from "zod";
import { RPC_HIGHLIGHT_LINE, RPC_RUN_TESTS } from "./bridge.js";
import { type EditorState, type TestRun, testRunInstructions } from "./editor.js";

export type CallBrowser = (method: string, payload: unknown, timeoutMs?: number) => Promise<string>;

/** Tools the technical interviewer can use on the candidate's screen. */
export function codingTools(editor: EditorState, callBrowser: CallBrowser) {
  return [
    llm.tool({
      name: "highlight_line",
      description:
        "Highlight one line in the candidate's editor with a very short note, to point at what you are talking about. Use the line numbers from the private editor context.",
      parameters: z.object({
        line_number: z.number().int().min(1).describe("Line number from the editor context."),
        note: z.string().max(80).describe("At most eight words. A question or observation, never the fix."),
      }),
      execute: async ({ line_number, note }) => {
        if (line_number > Math.max(1, editor.lineCount)) return `Their code only has ${editor.lineCount} lines.`;
        try {
          await callBrowser(RPC_HIGHLIGHT_LINE, { line: line_number, note }, 5_000);
          return "Highlighted. Refer to it naturally, for example 'look at line three'.";
        } catch {
          return "The editor is not reachable. Describe the line out loud instead.";
        }
      },
    }),
    llm.tool({
      name: "run_tests",
      description: "Run the problem's tests against the candidate's current code. Use it when they ask, or when they say they think they are done.",
      execute: async () => {
        try {
          const run = JSON.parse(await callBrowser(RPC_RUN_TESTS, {}, 10_000)) as TestRun;
          editor.lastRun = run;
          return testRunInstructions(run);
        } catch {
          return "The tests could not run from here. Ask the candidate to press Run tests.";
        }
      },
    }),
  ];
}
