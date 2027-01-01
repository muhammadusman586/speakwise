import { llm } from "@livekit/agents";
import { z } from "zod";
import { RPC_HIGHLIGHT_LINE, RPC_OPEN_PROBLEM, RPC_RUN_TESTS, RPC_SUGGEST_LINE } from "../bridge.js";
import type { CallBrowser } from "../coding-tools.js";
import { testRunReply, type MentorRun, type MentorState } from "./state.js";

/** Keeps a dictated suggestion to one short line, whatever the model sends. */
export function singleLine(code: string): string {
  return (code.split("\n").find((l) => l.trim()) ?? "").trimEnd().slice(0, 160);
}

/** What the code mentor can do in the learner's editor. */
export function mentorTools(state: MentorState, callBrowser: CallBrowser) {
  return [
    llm.tool({
      name: "dictate_code_line",
      description:
        "Show exactly ONE line of JavaScript in the learner's editor as a suggestion they accept with Tab. Only for the last rung of the hint ladder, or when they explicitly ask what to type. Never use it to write the solution.",
      parameters: z.object({
        line_number: z.number().int().min(1).describe("Where the line belongs, using the editor's line numbers. A blank line is filled; otherwise it goes on a new line below."),
        code: z.string().max(300).describe("One line of JavaScript, no newline, no comments."),
      }),
      execute: async ({ line_number, code }) => {
        const line = singleLine(code);
        if (!line) return "That line was empty. Say what you meant out loud.";
        try {
          await callBrowser(RPC_SUGGEST_LINE, { line: Math.min(line_number, Math.max(1, state.lineCount)), code: line }, 5_000);
          state.linesDictated += 1;
          return "The line is suggested in their editor; they press Tab to accept it. Mention it naturally, for example 'try this on line two', and do not read the code twice.";
        } catch {
          return "The editor is not reachable. Say the single line out loud instead.";
        }
      },
    }),
    llm.tool({
      name: "highlight_line",
      description: "Highlight a line in the learner's editor with a short note, to point at what you are talking about.",
      parameters: z.object({
        line_number: z.number().int().min(1).describe("Line number from the editor state."),
        note: z.string().max(80).describe("At most eight words. A question or observation, never the fix."),
      }),
      execute: async ({ line_number, note }) => {
        if (line_number > Math.max(1, state.lineCount)) return `Their code only has ${state.lineCount} lines.`;
        try {
          await callBrowser(RPC_HIGHLIGHT_LINE, { line: line_number, note }, 5_000);
          return "Highlighted.";
        } catch {
          return "The editor is not reachable. Describe the line out loud instead.";
        }
      },
    }),
    llm.tool({
      name: "run_tests",
      description: "Run the tests against the learner's current code and get the results.",
      execute: async () => {
        try {
          const run = JSON.parse(await callBrowser(RPC_RUN_TESTS, {}, 10_000)) as MentorRun;
          if (!state.recordRun(run)) return "The learner opened another problem, so this run does not count. Do not give a result; carry on with the problem that is open now.";
          return testRunReply(run);
        } catch {
          return "The tests could not run from here. Ask them to press Run tests.";
        }
      },
    }),
    llm.tool({
      name: "open_problem",
      description: "Open a different practice problem in the learner's editor, when they ask for one.",
      parameters: z.object({
        problem_id: z.string().describe(`One of: ${state.problems.map((p) => p.id).join(", ")}.`),
      }),
      execute: async ({ problem_id }) => {
        const problem = state.problems.find((p) => p.id === problem_id);
        if (!problem) return `Unknown problem. Available: ${state.problems.map((p) => `${p.id} (${p.title})`).join(", ")}.`;
        try {
          await callBrowser(RPC_OPEN_PROBLEM, { problemId: problem.id }, 5_000);
        } catch {
          return "The editor is not reachable, so the problem could not be opened. Ask them to pick it from the problem list.";
        }
        state.switchProblem(problem.id);
        return `Opened ${problem.title}. In this reply, ask them to read it and restate it in their own words, and do not mention their code or the editor.`;
      },
    }),
  ];
}
