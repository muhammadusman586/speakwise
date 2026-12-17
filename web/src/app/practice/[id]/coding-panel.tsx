"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { StateEffect, StateField } from "@codemirror/state";
import type { Room } from "livekit-client";
import { CheckCircle2, ChevronDown, Loader2, MessageSquareText, Play, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, type CodeSnapshot, type Problem, type TestRun } from "@/lib/api";
import { cn } from "@/lib/utils";
import { runTests } from "./runner";
import { sendCoachEvent, sendEditorState, useCoachEditorRequests } from "./coach-bridge";

/** Seconds the interviewer's highlight stays before fading. */
const HIGHLIGHT_MS = 10_000;

const setHighlight = StateEffect.define<number | null>();
const highlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setHighlight)) continue;
      if (e.value === null || e.value > tr.state.doc.lines) return Decoration.none;
      const line = tr.state.doc.line(e.value);
      return Decoration.set([Decoration.line({ class: "cm-coach-line" }).range(line.from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const editorLook = EditorView.theme({
  "&": { backgroundColor: "transparent", fontSize: "13.5px", height: "100%" },
  ".cm-gutters": { backgroundColor: "transparent", border: "none", color: "var(--text-4)" },
  ".cm-content": { fontFamily: "var(--font-geist-mono), ui-monospace, monospace", padding: "12px 0" },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "rgb(127 127 127 / 0.07)" },
  ".cm-coach-line": { backgroundColor: "rgb(245 158 11 / 0.16)", boxShadow: "inset 3px 0 0 #f59e0b" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { overflow: "auto" },
});

function useDarkMode() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    const read = () => setDark(el.classList.contains("dark"));
    read();
    const obs = new MutationObserver(read);
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

export type CodingPanelHandle = { saveNow: () => Promise<void> };

type Props = { sessionId: string; problem: Problem; saved: CodeSnapshot | null; room: Room; agentReady: boolean };

export const CodingPanel = forwardRef<CodingPanelHandle, Props>(function CodingPanel({ sessionId, problem, saved, room, agentReady }, ref) {
  const { getToken } = useAuth();
  const dark = useDarkMode();
  const cm = useRef<ReactCodeMirrorRef>(null);
  const [code, setCode] = useState(saved?.code ?? problem.starterCode);
  const [cursorLine, setCursorLine] = useState(2);
  const [run, setRun] = useState<TestRun | null>(saved?.run ?? null);
  const [running, setRunning] = useState(false);
  const [highlight, setHighlightNote] = useState<{ line: number; note: string } | null>(null);
  const [showStatement, setShowStatement] = useState(true);
  const latest = useRef({ code, run });
  useEffect(() => {
    latest.current = { code, run };
  }, [code, run]);
  const extensions = useMemo(() => [javascript(), highlightField, editorLook, EditorView.lineWrapping], []);

  // The interviewer sees the code as it is typed (short debounce), and again as soon as it joins.
  useEffect(() => {
    if (!agentReady) return;
    const t = setTimeout(() => void sendEditorState(room, code, cursorLine), 400);
    return () => clearTimeout(t);
  }, [room, agentReady, code, cursorLine]);

  const save = useCallback(async () => {
    try {
      await api(`/api/sessions/${sessionId}/code`, { method: "PUT", token: await getToken(), body: latest.current });
    } catch {
      // Saving is best effort; the next change or the end of the call tries again.
    }
  }, [getToken, sessionId]);

  useEffect(() => {
    const t = setTimeout(() => void save(), 3_000);
    return () => clearTimeout(t);
  }, [code, save]);

  useImperativeHandle(ref, () => ({ saveNow: save }), [save]);

  const execute = useCallback(async () => {
    setRunning(true);
    try {
      const result = await runTests(problem, latest.current.code);
      setRun(result);
      latest.current = { ...latest.current, run: result };
      void save();
      return result;
    } finally {
      setRunning(false);
    }
  }, [problem, save]);

  useEffect(() => {
    const view = cm.current?.view;
    if (!view) return;
    view.dispatch({ effects: setHighlight.of(highlight?.line ?? null) });
    if (!highlight) return;
    const t = setTimeout(() => setHighlightNote(null), HIGHLIGHT_MS);
    return () => clearTimeout(t);
  }, [highlight]);

  useCoachEditorRequests(room, {
    highlight: (line, note) => setHighlightNote({ line, note }),
    runTests: execute,
  });

  async function runFromButton() {
    const result = await execute();
    void sendCoachEvent(room, { type: "tests_run", run: result });
  }

  const allPassed = run && !run.fatalError && run.passed === run.total;

  return (
    <section className="product-frame flex min-h-[620px] min-w-0 flex-col overflow-hidden">
      <div className="border-b border-ink/[0.06] px-5 py-3.5">
        <button type="button" onClick={() => setShowStatement((v) => !v)} className="flex w-full items-center justify-between gap-3 text-left">
          <span className="flex items-center gap-2.5">
            <span className="text-[15px] font-semibold tracking-[-0.01em]">{problem.title}</span>
            <span className="chip capitalize">{problem.difficulty}</span>
          </span>
          <ChevronDown className={cn("size-4 text-[var(--text-3)] transition-transform", showStatement && "rotate-180")} />
        </button>
        {showStatement && (
          <div className="mt-3 space-y-3">
            <p className="text-[13.5px] leading-relaxed text-[var(--text-2)]">{problem.statement}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {problem.examples.map((ex) => (
                <div key={ex.input} className="rounded-lg border border-ink/[0.06] bg-ink/[0.02] px-3 py-2 font-mono text-[12px] leading-relaxed">
                  <p className="text-[var(--text-3)]">{ex.input}</p>
                  <p>→ {ex.output}</p>
                  {ex.note && <p className="font-sans text-[11.5px] text-[var(--text-4)]">{ex.note}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="relative min-h-[260px] flex-1">
        {highlight && (
          <div className="animate-rise absolute top-2 right-3 z-10 flex max-w-[70%] items-center gap-2 rounded-lg border border-amber-500/30 bg-background/90 px-2.5 py-1.5 text-[12px] shadow-sm backdrop-blur">
            <MessageSquareText className="size-3.5 shrink-0 text-amber-500" />
            <span className="font-medium">Line {highlight.line}</span>
            {highlight.note && <span className="truncate text-[var(--text-2)]">{highlight.note}</span>}
          </div>
        )}
        <CodeMirror
          ref={cm}
          value={code}
          onChange={setCode}
          onUpdate={(u) => {
            if (u.selectionSet || u.docChanged) setCursorLine(u.state.doc.lineAt(u.state.selection.main.head).number);
          }}
          extensions={extensions}
          theme={dark ? "dark" : "light"}
          height="100%"
          className="absolute inset-0 overflow-hidden [&_.cm-editor]:bg-transparent! [&_.cm-gutters]:bg-transparent! [&_.cm-theme]:h-full"
          basicSetup={{ foldGutter: false, highlightActiveLineGutter: true }}
          aria-label="Code editor"
        />
      </div>

      <div className="border-t border-ink/[0.06] bg-deep/40">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <p className="text-[12.5px] text-[var(--text-3)]">
            {running
              ? "Running tests…"
              : !run
                ? `${problem.tests.length} tests · JavaScript`
                : run.fatalError
                  ? "Your code did not run"
                  : `${run.passed} of ${run.total} tests passed`}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (confirm("Reset the editor to the starting code?")) setCode(problem.starterCode);
              }}
              className="btn-quiet h-8 px-2.5 text-[12.5px]"
              title="Reset to the starting code"
            >
              <RotateCcw data-icon="inline-start" /> Reset
            </Button>
            <Button size="sm" onClick={() => void runFromButton()} disabled={running} className="btn-brand h-8 px-3 text-[12.5px]">
              {running ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Play data-icon="inline-start" />} Run tests
            </Button>
          </div>
        </div>
        {run && (
          <div className="max-h-[180px] space-y-1.5 overflow-y-auto px-4 pb-3">
            {run.fatalError ? (
              <p className="rounded-lg border border-[#eb5757]/30 bg-[#eb5757]/10 px-3 py-2 font-mono text-[12px] text-danger-text">{run.fatalError}</p>
            ) : (
              <>
                {allPassed && <p className="text-[12.5px] font-medium text-emerald-600 dark:text-emerald-400">All tests pass. Now explain your solution and its complexity.</p>}
                {run.results.map((r, i) => (
                  <div key={i} className="flex items-start gap-2 font-mono text-[12px] leading-relaxed">
                    {r.passed ? (
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="mt-0.5 size-3.5 shrink-0 text-[#eb5757]" />
                    )}
                    <span className="min-w-0 break-words">
                      <span className="text-[var(--text-3)]">({r.input})</span>
                      {r.passed ? (
                        <span> → {r.actual}</span>
                      ) : (
                        <span>
                          {" "}
                          expected {r.expected}, got <span className="text-danger-text">{r.error ? `error: ${r.error}` : r.actual}</span>
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
});
