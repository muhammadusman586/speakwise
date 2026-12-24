"use client";
/**
 * CodeMirror pieces shared by the technical interview and the code mentor:
 * the coach's line highlight, a one-line suggestion accepted with Tab, and the look.
 */
import { useEffect, useState } from "react";
import { Decoration, EditorView, WidgetType, keymap, type DecorationSet } from "@codemirror/view";
import { Prec, StateEffect, StateField, type EditorState } from "@codemirror/state";

export const setHighlight = StateEffect.define<number | null>();

export const highlightField = StateField.define<DecorationSet>({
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

/** A suggested line: fills `pos`'s blank line, or goes on a new line after it. */
type Suggestion = { pos: number; text: string; fill: boolean };

export const setSuggestion = StateEffect.define<{ line: number; code: string } | null>();

class GhostWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly block: boolean,
  ) {
    super();
  }
  eq(other: GhostWidget) {
    return other.text === this.text && other.block === this.block;
  }
  toDOM() {
    const el = document.createElement(this.block ? "div" : "span");
    el.className = "cm-ghost-line";
    el.textContent = this.text;
    const key = document.createElement("span");
    key.className = "cm-ghost-key";
    key.textContent = "Tab";
    el.appendChild(key);
    return el;
  }
  ignoreEvent() {
    return false;
  }
}

const indentOf = (s: string) => /^\s*/.exec(s)![0];

/** The indentation a new line should get after `prev` (one level deeper after an opening brace). */
function indentAfter(state: EditorState, lineNo: number) {
  for (let n = lineNo; n >= 1; n--) {
    const text = state.doc.line(n).text;
    if (!text.trim()) continue;
    return indentOf(text) + (/[{[(]\s*$/.test(text) ? "  " : "");
  }
  return "";
}

/** What the suggestion will insert, indented to fit. */
function suggestionText(state: EditorState, s: Suggestion) {
  const code = s.text.trim();
  const lineNo = state.doc.lineAt(s.pos).number;
  return (s.fill ? indentAfter(state, lineNo - 1) : indentAfter(state, lineNo)) + code;
}

function ghostDecorations(state: EditorState, s: Suggestion | null): DecorationSet {
  if (!s) return Decoration.none;
  const text = suggestionText(state, s);
  const widget = Decoration.widget({ widget: new GhostWidget(s.fill ? text.trimStart() : text, !s.fill), side: 1, block: !s.fill });
  return Decoration.set([widget.range(s.fill ? state.doc.lineAt(s.pos).to : s.pos)]);
}

/** Block widgets must come straight from state, so the decorations are kept in the field. */
export const suggestionField = StateField.define<{ s: Suggestion | null; deco: DecorationSet }>({
  create: () => ({ s: null, deco: Decoration.none }),
  update(value, tr) {
    let next = value.s;
    let touched = false;
    for (const e of tr.effects) {
      if (!e.is(setSuggestion)) continue;
      touched = true;
      if (!e.value) next = null;
      else {
        const lineNo = Math.min(Math.max(1, e.value.line), tr.state.doc.lines);
        const line = tr.state.doc.line(lineNo);
        const fill = !line.text.trim();
        next = { pos: fill ? line.from : line.to, text: e.value.code, fill };
      }
    }
    if (!touched && next && tr.docChanged) next = { ...next, pos: tr.changes.mapPos(next.pos) };
    if (!touched && !tr.docChanged) return value;
    return { s: next, deco: ghostDecorations(tr.state, next) };
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});

/** Tab accepts the suggestion, Escape dismisses it. Without one, Tab behaves as usual. */
export const suggestionKeys = Prec.highest(
  keymap.of([
    {
      key: "Tab",
      run(view) {
        const s = view.state.field(suggestionField, false)?.s;
        if (!s) return false;
        const text = suggestionText(view.state, s);
        const line = view.state.doc.lineAt(s.pos);
        const change = s.fill ? { from: line.from, to: line.to, insert: text } : { from: line.to, insert: "\n" + text };
        const end = change.from + (s.fill ? text.length : text.length + 1);
        view.dispatch({ changes: change, selection: { anchor: end }, effects: setSuggestion.of(null), userEvent: "input.complete" });
        return true;
      },
    },
    {
      key: "Escape",
      run(view) {
        if (!view.state.field(suggestionField, false)?.s) return false;
        view.dispatch({ effects: setSuggestion.of(null) });
        return true;
      },
    },
  ]),
);

export const editorName = EditorView.contentAttributes.of({ "aria-label": "Code editor. Press Escape, then Tab, to leave." });

export const editorLook = EditorView.theme({
  "&": { backgroundColor: "transparent", fontSize: "13.5px", height: "100%" },
  ".cm-gutters": { backgroundColor: "transparent", border: "none", color: "var(--text-4)" },
  ".cm-content": { fontFamily: "var(--font-geist-mono), ui-monospace, monospace", padding: "12px 0" },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "rgb(127 127 127 / 0.07)" },
  ".cm-coach-line": { backgroundColor: "rgb(245 158 11 / 0.16)", boxShadow: "inset 3px 0 0 #f59e0b" },
  ".cm-ghost-line": { color: "rgb(16 185 129 / 0.75)", fontStyle: "italic", whiteSpace: "pre", paddingLeft: "6px" },
  ".cm-ghost-key": {
    marginLeft: "10px",
    padding: "0 5px",
    borderRadius: "4px",
    fontSize: "10.5px",
    fontStyle: "normal",
    border: "1px solid rgb(16 185 129 / 0.4)",
    color: "rgb(16 185 129)",
  },
  "&.cm-focused": { outline: "2px solid var(--ring)", outlineOffset: "-2px" },
  ".cm-scroller": { overflow: "auto" },
});

export function useDarkMode() {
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
