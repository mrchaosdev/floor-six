import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, Check, Columns2, FileCode2, MessageSquare, Rows2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, useDoc } from "@/dev/desk";
import { diffOf } from "@/dev/diff";
import { callOf, inkOf } from "@/dev/faces";
import { nameOf, parentOf } from "@/dev/tree";
import type { Diff } from "@/dev/wire";
import { DevHint } from "../DevHint";
import { DevLines, type Said } from "./DevLines";
import { MARK } from "./mark";
import { keepSide, wantsSide } from "./side";

/** What the team changed: one file after the other, ready to be taken along or left out. */
export default function DevDiff() {
  const { book, words, link, tell, whose, showDiff, openFile, diffAt, pinned, setPinned, goTo } = useDesk();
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
  const swap = () => { setSide(!side); keepSide(!side); };
  useEffect(() => { if (diffAt) setAt(diffAt.path); }, [diffAt]);
  // Notes go to whoever wrote the file, also when everybody's changes are shown together.
  const writer = (path: string) => whose ?? makers.findLast(({ id }) => book!.files[id].files.some((one) => one.path === path))?.id ?? null;
  const path = file?.path;
  const said = useMemo((): Said[] => {
    const name = (id: string) => { const agent = book?.agents.find((one) => one.id === id); return <b className="font-semibold" style={{ color: inkOf(agent) }}>{callOf(id, book?.agents)}</b>; };
    const mine = (one: { paper: string; path: string | null; agent: string }) => one.path === path && (!whose || one.agent === whose);
    return [
      ...(book?.notes ?? []).filter(({ note }) => mine(note)).map(({ id, note, reply }): Said => ({ id, line: note.line, quote: note.quote, full: `${note.text}${reply ? `\n${reply.text}` : ""}`, text: <>{name(note.agent)} {note.text} <span className="text-[var(--dim)]">{reply ? `${reply.changed ? words.notes.done : words.notes.kept}: ${reply.text}` : words.notes.waiting}</span></> })),
      ...pinned.filter(mine).map((note, n): Said => ({ id: `pin${n}`, line: note.line, quote: note.quote, full: note.text, text: <>{name(note.agent)} {note.text} <span className="text-[var(--dim)]">{words.notes.unsent}</span></>, onPress: () => goTo("you") })),
    ];
  }, [book?.notes, book?.agents, pinned, path, whose, words]);
  const maker = file ? writer(file.path) : null;
  // Somebody who was sent home cannot answer any more.
  const hears = maker && !["accepted", "stopped", "failed"].includes(book!.job.state);
  const count = (path: string) => (book?.notes ?? []).filter(({ note }) => note.path === path).length + pinned.filter((note) => note.path === path).length;
  const accept = async () => { setBusy(true); try { await link.call("POST", `/jobs/${job}/accept`, { files: left.size ? taken.map(({ path }) => path) : null }); } catch (error) { tell(error); } setBusy(false); };
  const press = (name: "n" | "p") => { box.current?.focus({ preventScroll: true }); box.current?.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: name, bubbles: true })); };
  const step = (event: KeyboardEvent, n: number) => { const next = { ArrowDown: n + 1, ArrowUp: n - 1 }[event.key]; if (next === undefined || !files[next]) return; event.preventDefault(); setAt(files[next].path); list.current?.querySelectorAll<HTMLElement>("[data-file]")[next]?.focus(); };

  return (
    <div className="dev-diff flex h-full min-h-0 flex-col">
      <div className="dev-diff-top flex flex-none flex-wrap items-center gap-2 border-b px-3 py-1.5">
        <label className="flex items-center gap-2 text-[var(--dim)]"><span className="max-sm:sr-only">{say.whose}</span><select value={whose ?? ""} onChange={(event) => showDiff(event.target.value || null)} className="field font-semibold"><option value="">{say.all}</option>{makers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
        {files.length ? <span className="code text-[12px] whitespace-nowrap max-sm:hidden">{say.files(files.length)} <span className="text-[var(--green)]">+{files.reduce((sum, { added }) => sum + added, 0)}</span> <span className="text-[var(--red)]">−{files.reduce((sum, { removed }) => sum + removed, 0)}</span></span> : null}
        <span className="ml-auto flex">
          <DevHint about="diff" words={words} />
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
                  {count(path) ? <span className="flex shrink-0 items-center gap-0.5 text-[11px] text-[var(--sun)]"><MessageSquare size={11} aria-hidden />{count(path)}</span> : null}
                  <span className="code shrink-0 text-[11px]"><span className="text-[var(--green)]">+{added}</span> <span className="text-[var(--red)]">−{removed}</span></span>
                </button>
              </li>
            ))}
          </ul>
          {file.binary ? <p className="p-4">{say.binary}</p> : <DevLines file={file} side={side} label={say.lines(file.path)} box={box} said={said} at={diffAt?.path === file.path ? diffAt : null} onSay={hears ? (line, quote, text) => setPinned((old) => [...old, { agent: maker, paper: "diff", version: book!.files[maker]?.version ?? 1, path: file.path, line, quote, text }]) : undefined} />}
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
      <DevLines file={file} side label={words.diff.lines(path)} box={box} />
    </div>
  );
}
