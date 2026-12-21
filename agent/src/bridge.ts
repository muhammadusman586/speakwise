/** How the coach and the learner's browser talk besides voice. Keep in sync with web/src/app/practice/[id]/coach-bridge.ts. */

/** Browser → coach events, such as "the learner opened a hint". */
export const TOPIC_EVENT = "speakwise.event";
/** Coach → browser RPC that shows a hint card and returns its sentence starter. */
export const RPC_SHOW_HINT = "speakwise.showHint";
/** Browser → coach: the learner's code and cursor, sent as they type (technical interview). */
export const TOPIC_EDITOR = "speakwise.editor";
/** Coach → browser RPC that highlights a line in the learner's editor with a short note. */
export const RPC_HIGHLIGHT_LINE = "speakwise.highlightLine";
/** Coach → browser RPC that runs the learner's tests and returns the results. */
export const RPC_RUN_TESTS = "speakwise.runTests";
/** Coach → browser RPC (code mentor) that shows one line of code as a suggestion the learner accepts with Tab. */
export const RPC_SUGGEST_LINE = "speakwise.suggestLine";
/** Coach → browser RPC (code mentor) that opens another practice problem. */
export const RPC_OPEN_PROBLEM = "speakwise.openProblem";
/** Coach → browser: how long ago call time 0 was, so the browser can line its recording up with the transcript. */
export const TOPIC_CLOCK = "speakwise.clock";
/** Coach → browser: the call is over (a timed drill ran out), so the browser should end it and open the report. */
export const TOPIC_END = "speakwise.end";
