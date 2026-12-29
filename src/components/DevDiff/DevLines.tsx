import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { CornerDownRight, MessageSquarePlus } from "lucide-react";
import { cn } from "@/lib/cn";
import { lineTall, useDesk, useRows } from "@/dev/desk";
import { placeOf } from "@/dev/notes";
import { COLOR_RULES, languageOf, paintLines, type Span } from "@/dev/paint";
import type { DiffLine, FileDiff, Hunk } from "@/dev/wire";

type Cell = { line: DiffLine; spans: Span[] | null } | null;
/** A note under a line. It is one row high as well; the whole of it is in the title. */
export type Said = { id: string; line: number | null; quote: string | null; text: ReactNode; full: string; onPress?: () => void };
type Row = { hunk: string; part: number; said?: undefined } | { said: Said; hunk?: undefined } | { hunk?: undefined; said?: undefined; left: Cell; right: Cell };
const TALL = lineTall();

/** The lines of a file, coloured as soon as its language has been fetched. */
function useCells(file: FileDiff): Cell[][] {
  const [paint, setPaint] = useState<{ file: FileDiff; old: Span[][]; now: Span[][] } | null>(null);
  useEffect(() => {
    let live = true;
    void languageOf(file.path).then((found) => {
      if (!live || !found) return;
      const all = file.hunks.flatMap(({ lines }) => lines);
      const of = (kind: DiffLine["kind"]) => paintLines(all.filter((line) => line.kind !== kind).map(({ text }) => text), found.support);
      setPaint({ file, old: of("add"), now: of("del") });
    });
    return () => { live = false; };
  }, [file]);
  return useMemo(() => {
    const colors = paint?.file === file ? paint : null;
    let [old, now] = [0, 0];
    return file.hunks.map(({ lines }) => lines.map((line): Cell => {
      const spans = colors ? (line.kind === "del" ? colors.old[old] : colors.now[now]) ?? null : null;
      if (line.kind !== "add") old++;
      if (line.kind !== "del") now++;
      return { line, spans };
    }));
  }, [file, paint]);
}

/** What goes out on the left, what comes in on the right, next to each other. */
function pairs(cells: Cell[]): Row[] {
  const rows: Row[] = [];
  for (let n = 0; n < cells.length;) {
    if (cells[n]!.line.kind === "same") { rows.push({ left: cells[n], right: cells[n] }); n++; continue; }
    const out: Cell[] = [], into: Cell[] = [];
    while (cells[n] && cells[n]!.line.kind !== "same") { (cells[n]!.line.kind === "del" ? out : into).push(cells[n]); n++; }
    for (let i = 0; i < Math.max(out.length, into.length); i++) rows.push({ left: out[i] ?? null, right: into[i] ?? null });
  }
  return rows;
}
const isLine = (row: Row | undefined): row is { left: Cell; right: Cell } => Boolean(row && row.hunk === undefined && !row.said);
/** The line of the new file that a row shows. */
const lineOf = (row: Row | undefined) => (isLine(row) && row.right?.line.new ? { line: row.right.line.new, text: row.right.line.text } : null);

type LineProps = { row: Row; n: number; side: boolean; here: boolean; kinds: Record<DiffLine["kind"], string>; note: string | null; onNote: (n: number) => void; move: string | null; onMove: (part: number) => void };
/** Drawn once, and left alone while you scroll past. */
const Line = memo(function Line({ row, n, side, here, kinds, note, onNote, move, onMove }: LineProps) {
  const style = { top: n * TALL, height: TALL, lineHeight: `${TALL}px` };
  if (row.hunk !== undefined) return <div className="dev-lines-hunk absolute inset-x-0 bg-[var(--t5)] px-3 text-[12px] text-[var(--dim)]" style={style}>{row.hunk}{move ? <button type="button" onClick={() => onMove(row.part)} aria-label={`${move}: ${row.hunk}`} className="ml-3 text-[var(--sun)] hover:text-white hover:underline pointer-coarse:min-h-0!">{move}</button> : null}</div>;
  if (row.said) return <div className="dev-lines-said absolute inset-x-0 flex items-center bg-[#2b2a1c] pl-24 max-sm:pl-3 font-[Bai_Jamjuree] text-[12.5px] text-[#ffe3a1]" style={style} title={row.said.full}><CornerDownRight size={12} aria-hidden className="mr-1.5 shrink-0" />{row.said.onPress ? <button type="button" onClick={row.said.onPress} className="min-h-0! truncate hover:text-white">{row.said.text}</button> : <span className="truncate">{row.said.text}</span>}</div>;
  const can = note && lineOf(row);
  const text = (cell: Cell, which: "old" | "new" | "both") => {
    const kind = cell?.line.kind;
    return (
      <span className={cn("flex min-w-0 flex-1", kind === "add" && "bg-[#1c4a34]/70", kind === "del" && "bg-[#5c2434]/70", !cell && "bg-[#ffffff08]")}>
        {which === "new" ? null : <span className="w-11 shrink-0 pr-2 text-right text-[var(--dim)] select-none">{cell?.line.old}</span>}
        {which === "old" ? null : can ? <button type="button" tabIndex={-1} title={note} aria-label={`${note} ${cell?.line.new}`} onClick={() => onNote(n)} className="group/line relative w-11 shrink-0 pr-2 text-right text-[var(--dim)] select-none hover:text-[var(--sun)] pointer-coarse:min-h-0!">{cell?.line.new}<MessageSquarePlus size={13} aria-hidden className="absolute top-1/2 left-0 -translate-y-1/2 opacity-0 group-hover/line:opacity-100 group-hover/row:opacity-70" /></button> : <span className="w-11 shrink-0 pr-2 text-right text-[var(--dim)] select-none">{cell?.line.new}</span>}
        <span className={cn("w-5 shrink-0 pr-1 text-center select-none", kind === "add" ? "text-[var(--green)]" : "text-[var(--red)]")}>{kind === "add" ? "+" : kind === "del" ? "−" : ""}{kind && kind !== "same" ? <span className="sr-only">{kinds[kind]}</span> : null}</span>
        <span className="whitespace-pre [tab-size:4]">{cell?.spans ? cell.spans.map(({ text, look }, n) => (look ? <i key={n} className={`not-italic ${look}`}>{text}</i> : text)) : cell?.line.text}</span>
      </span>
    );
  };
  return <div className={cn("dev-lines-row group/row absolute inset-x-0 flex", side && "gap-px", here && "shadow-[inset_3px_0_0_var(--sun)]")} style={style}>{side ? <>{text(row.left, "old")}{text(row.right, "new")}</> : text(row.left, "both")}</div>;
});

type Props = {
  file: FileDiff; side: boolean; label: string; box: RefObject<HTMLDivElement | null>;
  /** Notes on this file, and what to do with a new one. */
  said?: Said[]; onSay?: (line: number, quote: string, text: string) => void;
  /** The line to go to. A new `turn` goes there again. */
  at?: { line: number | null; turn: number } | null;
  /** What can be done with one piece of the change by itself, and doing it. */
  part?: { label: string; onPress: (hunk: Hunk) => void };
};

/** The changes in one file, one under the other or next to each other. n and p jump, j and k go line by line, c writes a note. */
export function DevLines({ file, side, label, box, said, onSay, at, part }: Props) {
  const { words } = useDesk();
  const cells = useCells(file);
  const [here, setHere] = useState(-1);
  const [writing, setWriting] = useState<{ line: number; quote: string } | null>(null);
  const plain = useMemo(() => cells.flatMap((all, n): Row[] => {
    const { oldStart, oldLines, newStart, newLines } = file.hunks[n];
    const [start, count] = newLines ? [newStart, newLines] : [oldStart, oldLines];
    return [{ hunk: words.diff.part(start, start + Math.max(count, 1) - 1), part: n }, ...(side ? pairs(all) : all.map((cell): Row => ({ left: cell, right: cell })))];
  }), [cells, file, side, words]);
  // A note stands under the line it is about, wherever that line went, and on top when the line is gone.
  const rows = useMemo(() => {
    if (!said?.length) return plain;
    const lines = plain.flatMap((row) => lineOf(row) ?? []);
    const placed = said.map((one) => ({ one, line: placeOf(one, lines) }));
    return [...placed.filter(({ line }) => line === null).map(({ one }): Row => ({ said: one })), ...plain.flatMap((row): Row[] => { const line = lineOf(row)?.line; return line ? [row, ...placed.filter((note) => note.line === line).map(({ one }) => ({ said: one }))] : [row]; })];
  }, [plain, said]);
  const { from, to } = useRows(box, rows.length, TALL);
  const long = useMemo(() => file.hunks.reduce((most, { lines }) => lines.reduce((most, { text }) => Math.max(most, text.replaceAll("\t", "    ").length), most), 20), [file]);
  // Where each change starts, for the keys that jump.
  const stops = useMemo(() => rows.flatMap((row, n) => { const changed = (one: Row | undefined) => isLine(one) && (one.left?.line.kind !== "same" || one.right?.line.kind !== "same"); return changed(row) && !changed(rows[n - 1]) ? [n] : []; }), [rows]);
  const look = (n: number, middle = false) => {
    const host = box.current;
    if (!host) return;
    if (middle || n * TALL < host.scrollTop || (n + 2) * TALL > host.scrollTop + host.clientHeight) host.scrollTop = Math.max(0, middle ? (n - 5) * TALL : n * TALL < host.scrollTop ? n * TALL : (n + 2) * TALL - host.clientHeight);
  };
  const jump = (way: 1 | -1) => {
    const now = here >= 0 ? here : Math.round((box.current?.scrollTop ?? 0) / TALL) - 1;
    const next = way > 0 ? stops.find((n) => n > now) : stops.findLast((n) => n < now);
    if (next !== undefined) { setHere(next); look(next, true); }
  };
  const step = (way: 1 | -1) => { let n = here < 0 ? Math.round((box.current?.scrollTop ?? 0) / TALL) - way : here; do n += way; while (rows[n] && !isLine(rows[n])); if (rows[n]) { setHere(n); look(n); } };
  const write = (n: number) => { const line = lineOf(rows[n]); if (line && onSay) { setHere(n); look(n); setWriting({ line: line.line, quote: line.text }); } };
  const pen = useRef(write);
  pen.current = write;
  const move = useRef((_: number) => {});
  move.current = (n) => { const hunk = file.hunks[n]; if (hunk) part?.onPress(hunk); };
  const [onMove] = useState(() => (n: number) => move.current(n));
  const [onNote] = useState(() => (n: number) => pen.current(n));
  const key = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLTextAreaElement) return;
    const act = { n: () => jump(1), p: () => jump(-1), j: () => step(1), k: () => step(-1), c: () => { const n = lineOf(rows[here]) ? here : stops.find((n) => n * TALL >= (box.current?.scrollTop ?? 0) && lineOf(rows[n])) ?? rows.findIndex((row) => lineOf(row)); write(n); } }[event.key];
    if (act) { event.preventDefault(); act(); }
  };
  useEffect(() => { setHere(-1); setWriting(null); if (box.current) box.current.scrollTop = Math.max(0, ((stops[0] ?? 0) - 6) * TALL); }, [file.path]);
  // Asked to go somewhere: the line itself, or where it would stand.
  const went = useRef(0);
  useEffect(() => {
    if (!at?.line || went.current === at.turn) return;
    went.current = at.turn;
    const n = rows.findIndex((row) => (lineOf(row)?.line ?? 0) >= at.line!);
    if (n >= 0) { setHere(n); look(n, true); }
  }, [at, rows]);

  const place = writing ? rows.findIndex((row) => lineOf(row)?.line === writing.line) : -1;
  return (
    <div ref={box} tabIndex={0} role="region" aria-label={label} onKeyDown={key} className="dev-lines code relative min-h-0 flex-1 overflow-auto">
      <style>{COLOR_RULES}</style>
      <div className="dev-lines-space relative" style={{ height: rows.length * TALL + (writing ? 120 : 0), minWidth: side ? `calc(${long * 2}ch + 10rem)` : `calc(${long}ch + 8rem)` }}>
        {rows.slice(from, to).map((row, i) => <Line key={from + i} row={row} n={from + i} side={side} here={from + i === here} kinds={words.diff.kinds} note={onSay ? words.notes.line : null} onNote={onNote} move={part?.label ?? null} onMove={onMove} />)}
        {writing && place >= 0 ? <Write key={writing.line} top={(place + 1) * TALL} onDone={(text) => { setWriting(null); box.current?.focus({ preventScroll: true }); if (text) onSay!(writing.line, writing.quote, text); }} /> : null}
      </div>
    </div>
  );
}

/** A box under the line, over the ones that follow. */
function Write({ top, onDone }: { top: number; onDone: (text: string) => void }) {
  const { notes: say } = useDesk().words;
  const [text, setText] = useState("");
  return (
    <form style={{ top }} onSubmit={(event) => { event.preventDefault(); onDone(text.trim()); }} className="dev-lines-write absolute left-3 z-10 w-[min(34rem,calc(100%-1.5rem))] border border-[var(--sun)] bg-[var(--t1)] p-2 font-[Bai_Jamjuree] text-[13px] shadow-xl">
      <textarea autoFocus rows={2} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onDone(""); } if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); onDone(text.trim()); } }} aria-label={say.text} placeholder={say.text} className="field w-full resize-none [field-sizing:content] min-h-12" />
      <div className="dev-lines-write-keys mt-1.5 flex justify-end gap-2"><button type="button" onClick={() => onDone("")} className="soft">{say.cancel}</button><button type="submit" disabled={!text.trim()} className="key">{say.pin}</button></div>
    </form>
  );
}
