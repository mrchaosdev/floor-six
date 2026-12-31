import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from "@codemirror/commands";
import { bracketMatching, foldGutter, foldKeymap, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { Annotation, Compartment, EditorState, Prec, StateEffect, StateField, Text, Transaction, type Extension } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, crosshairCursor, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, showTooltip, lineNumbers, rectangularSelection, type DecorationSet } from "@codemirror/view";
import type { Docs } from "@/dev/docs";
import { COLORS } from "@/dev/paint";
import { withLines, type Lines } from "@/dev/inline";
import type { Settings } from "@/dev/settings";

/** What is kept of a file while it is not on the screen: also what can be undone. */
type Kept = { state: EditorState; turn: number; top: number };
export type Spot = { line: number; column: number; chosen: number; cursors: number };

const THEME = EditorView.theme({
  "&": { height: "100%", backgroundColor: "var(--t0)", color: "#e6eaff", fontSize: "var(--code-size)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--code)", lineHeight: "1.55", scrollbarColor: "var(--t2) transparent", scrollbarWidth: "thin" },
  ".cm-content": { caretColor: "var(--sun)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--sun)", borderLeftWidth: "2px" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": { backgroundColor: "#34407f" },
  ".cm-gutters": { backgroundColor: "var(--t0)", color: "#7d88ba", border: "none" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--sun)" },
  ".cm-activeLine": { backgroundColor: "#ffffff08" },
  ".cm-wrong": { backgroundColor: "#ff938b1f" },
  ".cm-wrong-why": { paddingLeft: "2ch", color: "var(--red)", fontFamily: "\"Bai Jamjuree\", sans-serif", fontStyle: "italic" },
  ".cm-tooltip.cm-pick": { display: "flex", border: "1px solid var(--t3)", margin: "4px 0", boxShadow: "0 6px 18px #0009", fontFamily: "\"Bai Jamjuree\", sans-serif", fontSize: "13px" },
  ".cm-pick button": { padding: "4px 10px", cursor: "pointer" },
  ".cm-pick button:hover": { backgroundColor: "var(--t2)", color: "#fff" },
  ".cm-pick kbd": { marginLeft: "7px", color: "var(--dim)", fontFamily: "var(--code)", fontSize: "11px" },
  ".cm-foldGutter .cm-gutterElement": { color: "#7d88ba" },
  ".cm-foldPlaceholder": { backgroundColor: "var(--t5)", border: "none", color: "var(--t4)", padding: "0 6px" },
  ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": { backgroundColor: "#54609c80", outline: "none" },
  ".cm-nonmatchingBracket": { color: "var(--red)" },
  ".cm-selectionMatch": { backgroundColor: "#54609c59" },
  ".cm-searchMatch": { backgroundColor: "#f5c93b40", outline: "1px solid #f5c93b80" },
  ".cm-searchMatch-selected": { backgroundColor: "#f5c93b80" },
  ".cm-panels": { backgroundColor: "var(--t1)", color: "var(--t4)", fontFamily: "\"Bai Jamjuree\", sans-serif" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--line)" },
  ".cm-panel.cm-search": { padding: "6px 30px 6px 8px", fontSize: "13px" },
  ".cm-panel.cm-search label": { fontSize: "12px" },
  ".cm-panel.cm-search [name=close]": { color: "var(--t4)", fontSize: "18px", width: "24px", cursor: "pointer" },
  ".cm-textfield": { backgroundColor: "var(--t0)", border: "1px solid var(--t2)", color: "#e6eaff", fontSize: "13px", padding: "3px 8px" },
  ".cm-button": { backgroundImage: "none", backgroundColor: "var(--t5)", border: "none", color: "var(--t4)", fontSize: "12px", padding: "4px 10px", cursor: "pointer" },
  ".cm-button:hover": { backgroundColor: "var(--t2)", color: "#fff" },
  ".cm-tooltip": { backgroundColor: "var(--t1)", border: "1px solid var(--t2)", color: "var(--t4)" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--t2)", color: "#fff" },
}, { dark: true });

/** A change that came from the other half of the screen or from disk. */
const passedOn = Annotation.define<boolean>();
const [owner, language, wording, looks] = [new Compartment(), new Compartment(), new Compartment(), new Compartment()];
/** The same file may be open in both halves. */
const views = new Map<string, Set<EditorView>>();
const onDisk = new WeakMap<Docs, Map<string, { from: string; text: Text }>>();

/** The saved text in the shape the editor compares quickly. */
function saved(docs: Docs, path: string): Text {
  const all = onDisk.get(docs) ?? new Map<string, { from: string; text: Text }>();
  onDisk.set(docs, all);
  const from = docs.get(path)?.text ?? "";
  const known = all.get(path);
  if (known?.from === from) return known.text;
  const text = Text.of(from.split("\n"));
  all.set(path, { from, text });
  return text;
}

/** What went wrong in a line, behind the line itself. It moves along while you write. */
export type Wrong = { line: number; text: string };
class Why extends WidgetType {
  readonly text: string;
  constructor(text: string) { super(); this.text = text; }
  eq(other: Why) { return other.text === this.text; }
  toDOM() { const span = document.createElement("span"); span.className = "cm-wrong-why"; span.textContent = this.text; return span; }
}
const setWrong = StateEffect.define<Wrong[]>();
const wrongs = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, change) {
    for (const effect of change.effects) if (effect.is(setWrong)) {
      const all = new Map(effect.value.filter(({ line }) => line >= 1 && line <= change.state.doc.lines).map((one) => [one.line, one]));
      return Decoration.set([...all.values()].sort((a, b) => a.line - b.line).flatMap(({ line, text }) => { const { from, to } = change.state.doc.line(line); return [Decoration.line({ class: "cm-wrong" }).range(from), Decoration.widget({ widget: new Why(text), side: 1 }).range(to)]; }));
    }
    return marks.map(change.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** How this file moves a line in: with tabs, or with so many spaces. */
function stepOf(text: string) {
  const [, step] = text.match(/^(\t| {2,8})\S/m) ?? [];
  return !step ? "  " : step === "\t" ? "\t" : " ".repeat(Math.min(step.length, 4));
}

/** What the person chose about the page itself. It can change while a file is open. */
export type Looks = { wrap: boolean; lines: boolean; tab: Settings["tab"] };
const looksOf = ({ wrap, lines, tab }: Looks, text: string): Extension => [
  lines ? [lineNumbers(), highlightActiveLineGutter()] : [], wrap ? EditorView.lineWrapping : [],
  indentUnit.of(tab === "auto" ? stepOf(text) : tab === "tab" ? "\t" : " ".repeat(Number(tab))), EditorState.tabSize.of(Number(tab) || 4),
];

/** Words to finish come with Ctrl+Space only: by themselves they would take the Enter behind a Vietnamese word. */
const BASE: Extension = [
  highlightSpecialChars(), history(), foldGutter(), drawSelection(), dropCursor(), EditorState.allowMultipleSelections.of(true), indentOnInput(), syntaxHighlighting(COLORS), bracketMatching(), closeBrackets(), autocompletion({ activateOnTyping: false }),
  rectangularSelection(), crosshairCursor(), highlightActiveLine(), highlightSelectionMatches(), search({ top: true }), keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, indentWithTab]), wrongs, THEME,
];

export type Pick = { id: string; label: string; key?: string; run: () => void };
/** It stays the same one while the choice grows, so it moves along and does not blink. */
const barOf = (picks: Pick[]) => () => {
  const dom = document.createElement("div");
  dom.className = "cm-pick";
  for (const { id, label, key, run } of picks) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.pick = id;
    button.textContent = label;
    if (key) button.append(Object.assign(document.createElement("kbd"), { textContent: key }));
    // Not on "click": the choice would be gone by then.
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", run);
    dom.append(button);
  }
  return { dom };
};

type Hooks = { /** Ctrl and a click goes to where a name comes from. Nothing leaves Ctrl to the editor, which puts one more cursor there. */ onFollow: (() => void) | null; docs: Docs; path: string; label: string; phrases: Record<string, string>; looks: Looks; onSpot: (spot: Spot) => void; /** The person changed something, in this half of the screen. */ onWrite: () => void; /** They want these lines changed. */ onInline: () => boolean; /** What can be done with the words that are chosen, on a small bar next to them. */ picks: Pick[] };

const spotOf = (state: EditorState): Spot => {
  const { main, ranges } = state.selection;
  const line = state.doc.lineAt(main.head);
  return { line: line.number, column: main.head - line.from + 1, chosen: ranges.reduce((sum, { from, to }) => sum + to - from, 0), cursors: ranges.length };
};

/** Puts a file on the screen, the way it was left. */
export function showFile(parent: HTMLElement, { docs, path, label, phrases, looks: look, onSpot, onWrite, onInline, onFollow, picks }: Hooks) {
  const doc = docs.get(path)!;
  const create = barOf(picks);
  const mine: Extension = [
    picks.length ? showTooltip.compute(["selection"], ({ selection: { main, ranges } }) => (main.empty || ranges.length > 1 ? null : { pos: main.head, above: main.head < main.anchor, create })) : [],
    keymap.of([{ key: "Mod-i", run: onInline }]),
    onFollow ? Prec.high(EditorView.domEventHandlers({
      mousedown(event, view) {
        const at = event.button === 0 && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey ? view.posAtCoords({ x: event.clientX, y: event.clientY }) : null;
        if (at === null) return false;
        event.preventDefault();
        view.dispatch({ selection: { anchor: at } });
        view.focus();
        onFollow();
        return true;
      },
    })) : [],
    EditorView.contentAttributes.of({ "aria-label": label, spellcheck: "false", autocapitalize: "off", autocorrect: "off" }),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        if (!update.transactions.some((one) => one.annotation(passedOn))) for (const other of views.get(path) ?? []) if (other !== update.view) other.dispatch({ changes: update.changes, annotations: [passedOn.of(true), Transaction.addToHistory.of(false)] });
        const { doc } = update.state;
        const disk = saved(docs, path);
        docs.edited(path, !(disk.length === doc.length && disk.eq(doc)), () => update.view.state.doc.toString());
        if (!update.transactions.some((one) => one.annotation(passedOn))) onWrite();
      }
      if (update.docChanged || update.selectionSet) onSpot(spotOf(update.state));
    }),
  ];
  const kept = docs.kept.get(path) as Kept | undefined;
  // In the other half it may have been changed since.
  const [other] = views.get(path) ?? [];
  let state = other ? undefined : kept?.state;
  if (!state) state = EditorState.create({ doc: other?.state.doc ?? docs.now(path), extensions: [owner.of([]), language.of([]), wording.of([]), looks.of([]), BASE] });
  state = state.update({ effects: [owner.reconfigure(mine), looks.reconfigure(looksOf(look, doc.text)), wording.reconfigure(EditorState.phrases.of(phrases))] }).state;
  const view = new EditorView({ state, parent });
  const all = views.get(path) ?? new Set();
  views.set(path, all.add(view));
  docs.edited(path, doc.dirty, () => view.state.doc.toString());
  onSpot(spotOf(state));
  let turn = other ? doc.turn : kept?.turn ?? doc.turn;
  if (kept) requestAnimationFrame(() => { view.scrollDOM.scrollTop = kept.top; });

  return {
    view,
    look(now: Looks) { view.dispatch({ effects: looks.reconfigure(looksOf(now, docs.get(path)?.text ?? "")) }); },
    speak(support: Extension) { view.dispatch({ effects: language.reconfigure(support) }); },
    /** Takes over what came from disk, and touches only the part that is different so the cursor stays. */
    follow() {
      const now = docs.get(path);
      if (!now || now.turn === turn || now.state !== "text") return;
      turn = now.turn;
      const old = view.state.doc.toString(), next = now.text;
      if (old === next) return;
      let top = 0, end = 0;
      while (top < old.length && top < next.length && old[top] === next[top]) top++;
      while (end < old.length - top && end < next.length - top && old[old.length - 1 - end] === next[next.length - 1 - end]) end++;
      view.dispatch({ changes: { from: top, to: old.length - end, insert: next.slice(top, next.length - end) } });
    },
    /** The whole lines that are chosen, or the one with the cursor. */
    lines(): Lines {
      const { doc, selection: { main: { from, to } } } = view.state;
      const first = doc.lineAt(from), end = doc.lineAt(to), last = end.from === to && end.number > first.number ? doc.line(end.number - 1) : end;
      return { from: first.number, to: last.number, text: doc.sliceString(first.from, last.to) };
    },
    /** Other words for these lines, as one step that can be undone. False when they are no longer what they were. */
    replace(lines: Lines, next: string) {
      const { doc } = view.state, after = withLines(doc.toString(), lines, next);
      if (after === null) return false;
      const all = next === "" && doc.lines > lines.to - lines.from + 1, from = doc.line(lines.from).from, to = doc.line(lines.to).to;
      // A line that goes takes its end along, or for the last one the end of the line before.
      const changes = all ? (to < doc.length ? { from, to: to + 1 } : { from: from - 1, to }) : { from, to, insert: next };
      view.dispatch({ changes, selection: { anchor: changes.from + (all ? 0 : next.length) }, scrollIntoView: true, annotations: isolateHistory.of("full") });
      view.focus();
      return true;
    },
    spot() { const { line, column } = spotOf(view.state); return { line, column }; },
    mark(all: Wrong[]) { view.dispatch({ effects: setWrong.of(all) }); },
    go(line: number, column = 1) {
      const row = view.state.doc.line(Math.max(1, Math.min(view.state.doc.lines, line)));
      const at = Math.min(row.to, row.from + column - 1);
      view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: "center" }) });
      view.focus();
    },
    close() {
      all.delete(view);
      if (docs.get(path)) {
        docs.kept.set(path, { state: view.state, turn, top: view.scrollDOM.scrollTop } satisfies Kept);
        const last = view.state.doc;
        const [rest] = all;
        docs.edited(path, docs.get(path)!.dirty, () => (rest ? rest.state.doc : last).toString());
      }
      view.destroy();
    },
  };
}
