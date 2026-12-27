import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { ArrowDown, ArrowUp, Check, Columns2, FileCode2, Rows2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, useDoc, useRows } from "@/dev/desk";
import { diffOf } from "@/dev/diff";
import { COLOR_RULES, languageOf, paintLines, type Span } from "@/dev/paint";
import { nameOf, parentOf } from "@/dev/tree";
import type { Diff, DiffLine, FileDiff, GitMark } from "@/dev/wire";

type Cell = { line: DiffLine; spans: Span[] | null } | null;
type Row = { hunk: string } | { hunk?: undefined; left: Cell; right: Cell };
const TALL = 20;
const MARK: Record<GitMark, [string, string]> = { added: ["A", "text-[var(--green)]"], changed: ["M", "text-[var(--sun)]"], deleted: ["D", "text-[var(--red)]"], renamed: ["R", "text-[var(--blue)]"], untracked: ["U", "text-[var(--green)]"], conflict: ["!", "text-[var(--red)]"] };
const SIDE = "floor-six-dev-side";
const wantsSide = () => { try { return localStorage.getItem(SIDE) === "1"; } catch { return false; } };

/** The lines of a file, coloured as soon as its language has been fetched. */
function useCells(file: FileDiff | undefined): Cell[][] {
  const [paint, setPaint] = useState<{ file: FileDiff; old: Span[][]; now: Span[][] } | null>(null);
  useEffect(() => {
    if (!file) return;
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
    return (file?.hunks ?? []).map(({ lines }) => lines.map((line) => { const spans = line.kind === "del" ? colors?.old[old] : colors?.now[now]; if (line.kind !== "add") old++; if (line.kind !== "del") now++; return { line, spans: spans ?? null }; }));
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

/** Drawn once, and left alone while you scroll past. */
const Line = memo(function Line({ row, n, side, kinds }: { row: Row; n: number; side: boolean; kinds: Record<DiffLine["kind"], string> }) {
  const style = { top: n * TALL, height: TALL, lineHeight: `${TALL}px` };
  const text = (cell: Cell, which: "old" | "new" | "both") => {
    const kind = cell?.line.kind;
    return (
      <span className={cn("flex min-w-0 flex-1", kind === "add" && "bg-[#1c4a34]/70", kind === "del" && "bg-[#5c2434]/70", !cell && "bg-[#ffffff08]")}>
        {which === "new" ? null : <span className="w-11 shrink-0 pr-2 text-right text-[var(--dim)] select-none">{cell?.line.old}</span>}
        {which === "old" ? null : <span className="w-11 shrink-0 pr-2 text-right text-[var(--dim)] select-none">{cell?.line.new}</span>}
        <span className={cn("w-5 shrink-0 pr-1 text-center select-none", kind === "add" ? "text-[var(--green)]" : "text-[var(--red)]")}>{kind === "add" ? "+" : kind === "del" ? "−" : ""}{kind && kind !== "same" ? <span className="sr-only">{kinds[kind]}</span> : null}</span>
        <span className="whitespace-pre [tab-size:4]">{cell?.spans ? cell.spans.map(({ text, look }, n) => (look ? <i key={n} className={`not-italic ${look}`}>{text}</i> : text)) : cell?.line.text}</span>
      </span>
    );
  };
  if (row.hunk !== undefined) return <div className="dev-diff-hunk absolute inset-x-0 bg-[var(--t5)] px-3 text-[12px] text-[var(--dim)]" style={style}>{row.hunk}</div>;
  return <div className={cn("dev-diff-row absolute inset-x-0 flex", side && "gap-px")} style={style}>{side ? <>{text(row.left, "old")}{text(row.right, "new")}</> : text(row.left, "both")}</div>;
});

function DiffLines({ file, side, label, box }: { file: FileDiff; side: boolean; label: string; box: RefObject<HTMLDivElement | null> }) {
  const { words } = useDesk();
  const cells = useCells(file);
  const rows = useMemo(() => cells.flatMap((all, n): Row[] => {
    const { oldStart, oldLines, newStart, newLines } = file.hunks[n];
    return [{ hunk: `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@` }, ...(side ? pairs(all) : all.map((cell): Row => ({ left: cell, right: cell })))];
  }), [cells, file, side]);
  const { from, to } = useRows(box, rows.length, TALL);
  const long = useMemo(() => Math.max(20, ...file.hunks.flatMap(({ lines }) => lines.map(({ text }) => text.replaceAll("\t", "    ").length))), [file]);
  // Where each change starts, for the keys that jump.
  const stops = useMemo(() => rows.flatMap((row, n) => { const changed = (one: Row | undefined) => Boolean(one && one.hunk === undefined && (one.left?.line.kind !== "same" || one.right?.line.kind !== "same")); return changed(row) && !changed(rows[n - 1]) ? [n] : []; }), [rows]);
  const jump = (way: 1 | -1) => {
    const host = box.current;
    if (!host) return;
    const here = Math.round(host.scrollTop / TALL) + 3;
    const next = way > 0 ? stops.find((n) => n > here) : stops.findLast((n) => n < here);
    if (next !== undefined) host.scrollTop = Math.max(0, (next - 3) * TALL);
  };
  const key = (event: KeyboardEvent) => { if (event.ctrlKey || event.metaKey || event.altKey) return; if (event.key === "n" || event.key === "p") { event.preventDefault(); jump(event.key === "n" ? 1 : -1); } };
  useEffect(() => { if (box.current) box.current.scrollTop = Math.max(0, ((stops[0] ?? 0) - 6) * TALL); }, [file.path]);

  return (
    <div ref={box} tabIndex={0} role="region" aria-label={label} onKeyDown={key} className="dev-diff-lines code relative min-h-0 flex-1 overflow-auto text-[12.5px]">
      <style>{COLOR_RULES}</style>
      <div className="dev-diff-space relative" style={{ height: rows.length * TALL, minWidth: side ? `calc(${long * 2}ch + 10rem)` : `calc(${long}ch + 8rem)` }}>
        {rows.slice(from, to).map((row, i) => <Line key={from + i} row={row} n={from + i} side={side} kinds={words.diff.kinds} />)}
      </div>
    </div>
  );
}

/** What the team changed: one file after the other, ready to be taken along or left out. */
export default function DevDiff() {
  const { book, words, link, tell, whose, showDiff, openFile } = useDesk();
  const { diff: say } = words;
  const [diff, setDiff] = useState<Diff | null>(null);
  const [at, setAt] = useState("");
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [side, setSide] = useState(wantsSide);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const job = book?.job.id;
  const versions = book ? `${book.job.id}${whose}${book.job.state === "stopped"}${Object.entries(book.files).map(([id, { version }]) => id + version).join()}${book.agents.filter(({ state }) => state === "stopped").length}` : "";
  useEffect(() => {
    if (!job) return setDiff(null);
    let live = true;
    link.call<Diff>("GET", `/jobs/${job}/diff${whose ? `?agent=${encodeURIComponent(whose)}` : ""}`).then((all) => { if (live) setDiff(all); }, tell);
    return () => { live = false; };
  }, [versions, job, whose, link, tell]);

  const files = diff?.files ?? [];
  const file = files.find(({ path }) => path === at) ?? files[0];
  const makers = (book?.agents ?? []).filter(({ id }) => book?.files[id]);
  const takes = book?.job.state === "ready" && !whose;
  const taken = files.filter(({ path }) => !left.has(path));
  const swap = () => { const next = !side; setSide(next); try { localStorage.setItem(SIDE, next ? "1" : "0"); } catch { /* private window */ } };
  const accept = async () => { setBusy(true); try { await link.call("POST", `/jobs/${job}/accept`, { files: left.size ? taken.map(({ path }) => path) : null }); } catch (error) { tell(error); } setBusy(false); };
  const press = (name: "n" | "p") => { box.current?.focus({ preventScroll: true }); box.current?.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: name, bubbles: true })); };
  const step = (event: KeyboardEvent, n: number) => { const next = { ArrowDown: n + 1, ArrowUp: n - 1 }[event.key]; if (next === undefined || !files[next]) return; event.preventDefault(); setAt(files[next].path); list.current?.querySelectorAll<HTMLElement>("[data-file]")[next]?.focus(); };

  return (
    <div className="dev-diff flex h-full min-h-0 flex-col">
      <div className="dev-diff-top flex flex-none flex-wrap items-center gap-2 border-b px-3 py-1.5">
        <label className="flex items-center gap-2 text-[var(--dim)]"><span className="max-sm:sr-only">{say.whose}</span><select value={whose ?? ""} onChange={(event) => showDiff(event.target.value || null)} className="field font-semibold"><option value="">{say.all}</option>{makers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        {files.length ? <span className="code text-[12px] whitespace-nowrap max-sm:hidden">{say.files(files.length)} <span className="text-[var(--green)]">+{files.reduce((sum, { added }) => sum + added, 0)}</span> <span className="text-[var(--red)]">−{files.reduce((sum, { removed }) => sum + removed, 0)}</span></span> : null}
        <span className="ml-auto flex">
          <button type="button" onClick={() => press("p")} title={say.before} aria-label={say.before} className="icon"><ArrowUp size={14} /></button>
          <button type="button" onClick={() => press("n")} title={say.next} aria-label={say.next} className="icon"><ArrowDown size={14} /></button>
          <button type="button" onClick={swap} title={side ? say.one : say.side} aria-label={side ? say.one : say.side} className="icon">{side ? <Rows2 size={14} /> : <Columns2 size={14} />}</button>
          {file && file.mark !== "deleted" ? <button type="button" onClick={() => openFile(file.path)} title={say.open} aria-label={say.open} className="icon"><FileCode2 size={14} /></button> : null}
        </span>
        {takes ? <button type="button" disabled={busy || !taken.length} onClick={() => void accept()} className="key"><Check size={14} aria-hidden />{say.accept(taken.length)}</button> : null}
      </div>
      {!file ? <p className="grid flex-1 place-items-center p-4 text-[var(--dim)]">{say.none}</p> : (
        <div className="dev-diff-body flex min-h-0 flex-1 max-sm:flex-col">
          <ul ref={list} aria-label={say.files(files.length)} className="w-56 flex-none overflow-auto border-r py-1 max-sm:max-h-40 max-sm:w-full max-sm:border-r-0 max-sm:border-b">
            {files.map(({ path, mark, added, removed }, n) => (
              <li key={path} className={cn("flex items-center gap-2 pr-2 pl-3 hover:bg-[var(--t5)]", path === file.path && "bg-[var(--t5)]", left.has(path) && "opacity-60")}>
                {takes ? <input type="checkbox" checked={!left.has(path)} aria-label={say.take(nameOf(path))} title={say.take(nameOf(path))} onChange={() => setLeft((old) => { const next = new Set(old); if (!next.delete(path)) next.add(path); return next; })} className="accent-[var(--sun)]" /> : null}
                <button type="button" data-file aria-current={path === file.path} title={path} onClick={() => setAt(path)} onKeyDown={(event) => step(event, n)} className={cn("flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left", path === file.path && "text-white")}>
                  <span className={cn("w-3 text-[12px] font-bold", MARK[mark][1])}>{MARK[mark][0]}</span>
                  <span className="min-w-0 flex-1 truncate">{nameOf(path)} <span className="text-[11px] text-[var(--dim)]">{parentOf(path)}</span></span>
                  <span className="code shrink-0 text-[11px]"><span className="text-[var(--green)]">+{added}</span> <span className="text-[var(--red)]">−{removed}</span></span>
                </button>
              </li>
            ))}
          </ul>
          {file.binary ? <p className="p-4">{say.binary}</p> : <DiffLines file={file} side={side} label={say.lines(file.path)} box={box} />}
        </div>
      )}
    </div>
  );
}

/** Your version of a file next to the one somebody else wrote to disk. */
export function DevCompare({ path }: { path: string }) {
  const { docs, words } = useDesk();
  const doc = useDoc(docs, path);
  const box = useRef<HTMLDivElement>(null);
  const disk = doc?.clash?.text ?? null;
  const file = useMemo(() => (disk === null ? null : diffOf(path, disk, docs.now(path))), [disk, docs, path]);
  if (!file) return <p className="grid h-full place-items-center p-4 text-[var(--dim)]">{words.diff.none}</p>;
  return (
    <div className="dev-diff-compare flex h-full min-h-0 flex-col">
      <div className="dev-diff-sides flex flex-none border-b py-1 font-semibold"><span className="flex-1 px-3 text-[var(--red)]">− {words.diff.disk}</span><span className="flex-1 px-3 text-[var(--green)]">+ {words.diff.mine}</span></div>
      <DiffLines file={file} side label={words.diff.lines(path)} box={box} />
    </div>
  );
}
