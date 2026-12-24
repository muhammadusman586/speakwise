"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { EditorView } from "@codemirror/view";
import { CheckCircle2, ChevronDown, Loader2, MessageSquareText, Play, RotateCcw, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { editorLook, editorName, highlightField, setHighlight, setSuggestion, suggestionField, suggestionKeys, useDarkMode } from "@/components/code/editor-kit";
import type { Problem, TestRun } from "@/lib/api";
import { cn } from "@/lib/utils";

const HIGHLIGHT_MS = 10_000;

export type MentorEditorHandle = {
  highlight: (line: number, note: string) => void;
  suggest: (line: number, code: string) => void;
};

type Props = {
  problem: Problem;
  code: string;
  onChange: (code: string) => void;
  onCursor: (line: number) => void;
  run: TestRun | null;
  running: boolean;
  onRun: () => void;
};

export const MentorEditor = forwardRef<MentorEditorHandle, Props>(function MentorEditor({ problem, code, onChange, onCursor, run, running, onRun }, ref) {
  const dark = useDarkMode();
  const cm = useRef<ReactCodeMirrorRef>(null);
  const [highlight, setHighlightNote] = useState<{ line: number; note: string } | null>(null);
  const [suggested, setSuggested] = useState(false);
  const [showStatement, setShowStatement] = useState(true);
  const extensions = useMemo(
    () => [
      javascript(),
      highlightField,
      suggestionField,
      suggestionKeys,
      editorLook,
      editorName,
      EditorView.lineWrapping,
      EditorView.updateListener.of((u) => {
        const has = !!u.state.field(suggestionField, false)?.s;
        if (has !== !!u.startState.field(suggestionField, false)?.s) setSuggested(has);
      }),
    ],
    [],
  );

  useImperativeHandle(ref, () => ({
    highlight: (line, note) => setHighlightNote({ line, note }),
    suggest: (line, codeLine) => {
      const view = cm.current?.view;
      if (!view) return;
      view.dispatch({ effects: setSuggestion.of({ line, code: codeLine }) });
      view.focus();
    },
  }));

  useEffect(() => {
    const view = cm.current?.view;
    if (!view) return;
    view.dispatch({ effects: setHighlight.of(highlight?.line ?? null) });
    if (!highlight) return;
    const t = setTimeout(() => setHighlightNote(null), HIGHLIGHT_MS);
    return () => clearTimeout(t);
  }, [highlight]);

  // A new problem clears the mentor's marks.
  useEffect(() => {
    setHighlightNote(null);
    cm.current?.view?.dispatch({ effects: setSuggestion.of(null) });
  }, [problem.id]);

  const allPassed = run && !run.fatalError && run.passed === run.total;

  return (
    <section className="group/editor product-frame flex min-h-[620px] min-w-0 flex-col overflow-hidden">
      <div className="border-b border-ink/[0.06] px-5 py-3.5">
        <button type="button" aria-expanded={showStatement} onClick={() => setShowStatement((v) => !v)} className="flex w-full items-center justify-between gap-3 text-left">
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
                <div key={ex.input} className="rounded-lg border border-ink/[0.06] bg-ink/[0.02] px-3 py-2 font-mono text-[13px] leading-relaxed">
                  <p className="text-[var(--text-3)]">{ex.input}</p>
                  <p>→ {ex.output}</p>
                  {ex.note && <p className="font-sans text-[13px] text-[var(--text-4)]">{ex.note}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="relative min-h-[260px] flex-1">
        <div className="absolute top-2 right-3 z-10 flex max-w-[70%] flex-col items-end gap-1.5">
          {highlight && (
            <div className="animate-rise flex items-center gap-2 rounded-lg border border-amber-500/30 bg-background/90 px-2.5 py-1.5 text-[13px] shadow-sm backdrop-blur">
              <MessageSquareText className="size-3.5 shrink-0 text-amber-500" />
              <span className="font-medium">Line {highlight.line}</span>
              {highlight.note && <span className="truncate text-[var(--text-2)]">{highlight.note}</span>}
            </div>
          )}
          {suggested && (
            <div className="animate-rise flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-background/90 px-2.5 py-1.5 text-[13px] shadow-sm backdrop-blur">
              <Sparkles className="size-3.5 shrink-0 text-emerald-500" />
              <span>
                Press <kbd className="rounded border border-ink/15 px-1 font-mono text-[13px]">Tab</kbd> to accept, <kbd className="rounded border border-ink/15 px-1 font-mono text-[13px]">Esc</kbd> to dismiss
              </span>
            </div>
          )}
        </div>
        <CodeMirror
          ref={cm}
          value={code}
          onChange={onChange}
          onUpdate={(u) => {
            if (u.selectionSet || u.docChanged) onCursor(u.state.doc.lineAt(u.state.selection.main.head).number);
          }}
          extensions={extensions}
          theme={dark ? "dark" : "light"}
          height="100%"
          className="absolute inset-0 overflow-hidden [&_.cm-editor]:bg-transparent! [&_.cm-gutters]:bg-transparent! [&_.cm-theme]:h-full"
          basicSetup={{ foldGutter: false, highlightActiveLineGutter: true }}
        />
      </div>

      <div className="border-t border-ink/[0.06] bg-deep/40">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <p className="text-[13px] text-[var(--text-3)]">
            <span role="status">{running ? "Running tests…" : !run ? `${problem.tests.length} tests · JavaScript` : run.fatalError ? "Your code did not run" : `${run.passed} of ${run.total} tests passed`}</span>
            <span className="hidden md:group-has-[.cm-focused]/editor:inline"> · Esc then Tab to leave</span>
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (confirm("Reset the editor to the starting code?")) onChange(problem.starterCode);
              }}
              className="btn-quiet h-8 px-2.5 text-[13px]"
              title="Reset to the starting code"
            >
              <RotateCcw data-icon="inline-start" /> Reset
            </Button>
            <Button size="sm" onClick={onRun} disabled={running} className="btn-brand h-8 px-3 text-[13px]">
              {running ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Play data-icon="inline-start" />} Run tests
            </Button>
          </div>
        </div>
        {run && (
          <div className="max-h-[180px] space-y-1.5 overflow-y-auto px-4 pb-3">
            {run.fatalError ? (
              <p className="rounded-lg border border-[#eb5757]/30 bg-[#eb5757]/10 px-3 py-2 font-mono text-[13px] text-danger-text">{run.fatalError}</p>
            ) : (
              <>
                {allPassed && <p className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400">All tests pass. Can you explain the time and space complexity?</p>}
                {run.results.map((r, i) => (
                  <div key={i} className="flex items-start gap-2 font-mono text-[13px] leading-relaxed">
                    {r.passed ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-500" /> : <XCircle className="mt-0.5 size-3.5 shrink-0 text-[#eb5757]" />}
                    <span className="min-w-0 break-words">
                      <span className="sr-only">{r.passed ? "Passed" : "Failed"} </span>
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
