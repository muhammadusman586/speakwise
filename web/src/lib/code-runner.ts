/**
 * Runs the learner's code against a problem's tests in a Web Worker, so an endless
 * loop can't freeze the call page. The worker is thrown away after each run.
 */
import type { Problem, TestRun } from "@/lib/api";

const TIMEOUT_MS = 3_000;
/** Keep results small: they travel to the interviewer and the API. */
const MAX_TEXT = 200;

const WORKER_SOURCE = `
const show = (v) => { if (v === undefined) return "undefined"; try { return JSON.stringify(v); } catch { return String(v); } };
const clip = (s) => s.length > ${MAX_TEXT} ? s.slice(0, ${MAX_TEXT}) + "…" : s;
const norm = (v, mode) => mode === "unordered" && Array.isArray(v) ? [...v].sort((a, b) => (a > b ? 1 : a < b ? -1 : 0)) : v;
self.onmessage = (e) => {
  const { code, functionName, tests, compare } = e.data;
  let fn;
  try {
    fn = new Function(code + "\\n;return typeof " + functionName + " === 'function' ? " + functionName + " : undefined;")();
  } catch (err) {
    self.postMessage({ fatalError: "Your code has a syntax error: " + (err && err.message ? err.message : String(err)) });
    return;
  }
  if (typeof fn !== "function") {
    self.postMessage({ fatalError: "The function " + functionName + " was not found. Keep its original name." });
    return;
  }
  const results = tests.map((t) => {
    const input = clip(t.args.map(show).join(", "));
    const expected = clip(show(t.expected));
    try {
      const actual = fn(...structuredClone(t.args));
      const passed = show(norm(actual, compare)) === show(norm(t.expected, compare));
      return { passed, input, expected, actual: clip(show(actual)) };
    } catch (err) {
      return { passed: false, input, expected, actual: "", error: clip(err && err.message ? err.message : String(err)) };
    }
  });
  self.postMessage({ results });
};
`;

export function runTests(problem: Problem, code: string): Promise<TestRun> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "application/javascript" }));
    const worker = new Worker(url);
    const total = problem.tests.length;
    const finish = (run: TestRun) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(run);
    };
    const timer = setTimeout(
      () => finish({ passed: 0, total, results: [], fatalError: `Stopped after ${TIMEOUT_MS / 1000} seconds. Is there an endless loop?` }),
      TIMEOUT_MS,
    );
    worker.onmessage = (e: MessageEvent<{ results?: TestRun["results"]; fatalError?: string }>) => {
      const results = e.data.results ?? [];
      finish({ passed: results.filter((r) => r.passed).length, total, results, ...(e.data.fatalError ? { fatalError: e.data.fatalError } : {}) });
    };
    worker.onerror = (e) => {
      e.preventDefault();
      finish({ passed: 0, total, results: [], fatalError: e.message || "The code could not run" });
    };
    worker.postMessage({ code, functionName: problem.functionName, tests: problem.tests, compare: problem.compare ?? "exact" });
  });
}
