import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { CaseSensitive, ChevronDown, LoaderCircle, Regex, Replace, Search, Square, Undo2, WholeWord } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, useRows } from "@/dev/desk";
import { errorOf } from "@/dev/client";
import { inText, replaced, type Replacing } from "@/dev/replace";
import { nameOf, parentOf } from "@/dev/tree";
import type { FileText, Hit, HitsPart, Saved } from "@/dev/wire";
import { DevIcon } from "../DevIcon";

const TALL = 22;
/** What was found so far. `stopped`: the person did not wait for the rest. */
type Hits = { hits: Hit[]; files: number; cut: boolean; stopped?: boolean };
type Row = { path: string; count: number; hits?: undefined } | { path?: undefined; /** All in one line. */ hits: Hit[] };
type Asked = { q: string; regex: boolean; case: boolean; word: boolean };
/** What it was before and what we made of it, to take it back. */
type Done = { path: string; before: string; after: string }[];

/** What was asked and what can be taken back, for when the tab was closed or another one was shown. */
type Kept = { asked: Asked; into: string; replacing: boolean; done: Done; told: string };
const NEW: Kept = { asked: { q: "", regex: false, case: false, word: false }, into: "", replacing: false, done: [], told: "" };
const memory = new Map<string, Kept>();

/** Words in the whole project, and other words in their place. */
export function DevSearch() {
  const { link, project, words, tell, openFile, docs, ask, goTo } = useDesk();
  const { search: say } = words;
  const [before] = useState(() => memory.get(project.id) ?? NEW);
  const [asked, setAsked] = useState(before.asked);
  const [hits, setHits] = useState<Hits | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [into, setInto] = useState(before.into);
  const [replacing, setReplacing] = useState(before.replacing);
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [shut, setShut] = useState<Set<string>>(new Set());
  const [going, setGoing] = useState<{ at: number; of: number } | null>(null);
  const [done, setDone] = useState(before.done);
  const [told, setTold] = useState(before.told);
  useEffect(() => { memory.set(project.id, { asked, into, replacing, done, told }); }, [project.id, asked, into, replacing, done, told]);
  const stop = useRef<AbortController | null>(null);
  const halt = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); return () => { stop.current?.abort(); halt.current = true; }; }, []);

  const [turn, setTurn] = useState(0);
  useEffect(() => {
    stop.current?.abort();
    setWrong(null);
    if (!asked.q) { setHits(null); setBusy(false); return; }
    const mine = new AbortController();
    stop.current = mine;
    const timer = setTimeout(() => {
      setBusy(true);
      // The old ones stay until there is something new, so that nothing blinks while you type.
      let all: Hit[] = [], first = true;
      const files = new Set<string>();
      const flags = (["regex", "case", "word"] as const).map((name) => `${name}=${asked[name] ? 1 : 0}`).join("&");
      link.lines<HitsPart>(`/projects/${project.id}/search/live?q=${encodeURIComponent(asked.q)}&${flags}`, ({ hits, done, cut }) => {
        if (mine.signal.aborted) return;
        // New ones go to the end: what you are about to press does not move away.
        all = [...all, ...hits];
        for (const { path } of hits) files.add(path);
        setHits({ hits: all, files: files.size, cut });
        if (first) { first = false; setLeft(new Set()); if (box.current) box.current.scrollTop = 0; }
        if (done) setBusy(false);
      }, mine.signal).catch((error) => {
        if (mine.signal.aborted) return;
        setBusy(false);
        const problem = errorOf(error);
        if (problem.code === "badRequest") { setHits(null); setWrong(problem.detail ?? ""); } else tell(error);
      });
    }, 200);
    return () => { clearTimeout(timer); mine.abort(); };
  }, [asked, turn, link, project.id, tell]);

  const how: Replacing = { ...asked, into };
  const rows = useMemo((): Row[] => {
    const byFile = new Map<string, Hit[]>();
    for (const hit of hits?.hits ?? []) { const all = byFile.get(hit.path); if (all) all.push(hit); else byFile.set(hit.path, [hit]); }
    return [...byFile].flatMap(([path, all]): Row[] => [{ path, count: all.length }, ...(shut.has(path) ? [] : all.reduce<Hit[][]>((lines, hit) => { if (lines.at(-1)?.[0].line === hit.line) lines.at(-1)!.push(hit); else lines.push([hit]); return lines; }, []).map((hits) => ({ hits })))]);
  }, [hits, shut]);
  const { from, to } = useRows(box, rows.length, TALL);
  const paths = [...new Set((hits?.hits ?? []).map(({ path }) => path))].filter((path) => !left.has(path));
  const chosen = (hits?.hits ?? []).filter(({ path }) => !left.has(path));

  const change = async (jobs: { path: string; make: (text: string) => string | null }[]) => {
    halt.current = false;
    const made: Done = [], kept: string[] = [];
    for (const [n, { path, make }] of jobs.entries()) {
      if (halt.current) break;
      setGoing({ at: n, of: jobs.length });
      // What you are typing in is not changed behind your back.
      if (docs.get(path)?.dirty) { kept.push(path); continue; }
      try {
        const file = await link.call<FileText>("GET", `/projects/${project.id}/file?path=${encodeURIComponent(path)}`);
        const after = file.text === null ? null : make(file.text);
        if (after === null) { kept.push(path); continue; }
        if (after === file.text) continue;
        await link.call<Saved>("PUT", `/projects/${project.id}/file`, { path, text: after, stamp: file.stamp });
        made.push({ path, before: file.text!, after });
      } catch (error) { if (errorOf(error).code === "offline") { tell(error); break; } kept.push(path); }
    }
    setGoing(null);
    setTurn((old) => old + 1);
    return { made, kept };
  };
  const replaceAll = async () => {
    const yes = await ask({ title: say.replaceAsk(chosen.length, paths.length), text: say.replaceText, code: `${asked.q}\n→ ${into || say.nothing}`, answers: [{ id: "no", label: words.middle.cancel }, { id: "yes", label: say.replace, look: "main" }] });
    if (yes !== "yes") return;
    const { made, kept } = await change(paths.map((path) => ({ path, make: (text) => inText(text, chosen.filter((hit) => hit.path === path), how) })));
    setDone(made);
    setTold([say.replaced(made.length), kept.length ? say.skipped(kept.map(nameOf)) : ""].filter(Boolean).join(" "));
  };
  const undo = async () => {
    const { made, kept } = await change(done.map(({ path, before, after }) => ({ path, make: (text) => (text === after ? before : null) })));
    setDone([]);
    setTold([say.undone(made.length), kept.length ? say.skipped(kept.map(nameOf)) : ""].filter(Boolean).join(" "));
  };
  const flag = (name: "case" | "word" | "regex", Icon: typeof Regex) => <button type="button" aria-pressed={asked[name]} onClick={() => setAsked({ ...asked, [name]: !asked[name] })} title={say[name]} aria-label={say[name]} className={cn("icon", asked[name] && "bg-[var(--sun)] text-[#14182f] hover:bg-[#ffdc6b] hover:text-[#14182f]")}><Icon size={15} /></button>;

  return (
    <div className="dev-search flex h-full min-h-0 flex-col">
      <div className="dev-search-top grid flex-none gap-1.5 border-b px-3 py-2">
        <div className="dev-search-find flex items-center gap-1">
          <span className="relative min-w-0 flex-1"><Search size={13} aria-hidden className="absolute top-1/2 left-2 -translate-y-1/2 text-[var(--dim)]" /><input ref={input} data-part="search" value={asked.q} onChange={(event) => { setAsked({ ...asked, q: event.target.value }); setTold(""); }} aria-label={say.find} placeholder={say.find} spellCheck={false} className="field code w-full pl-7" /></span>
          {flag("case", CaseSensitive)}{flag("word", WholeWord)}{flag("regex", Regex)}
          <button type="button" aria-expanded={replacing} onClick={() => setReplacing(!replacing)} title={say.replaceWith} aria-label={say.replaceWith} className={cn("icon", replacing && "text-white")}><Replace size={14} /></button>
        </div>
        {replacing ? (
          <div className="dev-search-into flex items-center gap-1.5">
            <input value={into} onChange={(event) => setInto(event.target.value)} aria-label={say.replaceWith} placeholder={say.replaceWith} spellCheck={false} className="field code min-w-0 flex-1" />
            <button type="button" disabled={!chosen.length || Boolean(going) || busy} onClick={() => void replaceAll()} className="key">{say.replace}{chosen.length ? ` ${chosen.length}` : ""}</button>
          </div>
        ) : null}
        <div className="dev-search-told flex min-h-5 items-center gap-2 text-[12px] text-[var(--dim)]" role="status">
          {busy || going ? <><LoaderCircle size={12} aria-hidden className="turn" />{going ? `${going.at + 1}/${going.of}` : hits?.hits.length ? `${say.busy}: ${say.count(hits.hits.length, hits.files)}` : say.busy}<button type="button" onClick={() => { halt.current = true; if (busy) setHits((old) => (old ? { ...old, stopped: true } : { hits: [], files: 0, cut: false, stopped: true })); stop.current?.abort(); setBusy(false); }} className="soft min-h-5 py-0"><Square size={10} fill="currentColor" aria-hidden />{say.stop}</button></> : wrong !== null ? <span className="text-[var(--red)]">{say.wrong} {wrong}</span> : told ? <span className="text-white">{told}</span> : hits ? <span>{hits.hits.length ? say.count(hits.hits.length, hits.files) : say.none}{hits.stopped ? ` ${say.stopped}` : hits.cut ? ` ${say.cut}` : ""}</span> : null}
          {done.length && !going ? <button type="button" onClick={() => void undo()} className="soft min-h-5 py-0"><Undo2 size={11} aria-hidden />{say.undo}</button> : null}
          {done.length && !going && project.git ? <button type="button" onClick={() => goTo("git")} className="min-h-0! text-[var(--blue)] hover:underline">{words.git.title}</button> : null}
        </div>
      </div>
      <div ref={box} tabIndex={0} role="region" aria-label={say.title} className="dev-search-hits relative min-h-0 flex-1 overflow-auto">
        <div className="dev-search-space relative" style={{ height: rows.length * TALL }}>
          {rows.slice(from, to).map((row, i) => {
            const style = { top: (from + i) * TALL, height: TALL };
            if (row.path !== undefined) {
              const { path, count } = row;
              const closed = shut.has(path);
              return (
                <div key={path} style={style} className="dev-search-file absolute inset-x-0 flex items-center gap-1.5 bg-[var(--t1)] pr-3 pl-2">
                  {replacing ? <input type="checkbox" checked={!left.has(path)} onChange={() => setLeft((old) => { const next = new Set(old); if (!next.delete(path)) next.add(path); return next; })} aria-label={say.take(nameOf(path))} title={say.take(nameOf(path))} className="ml-1 accent-[var(--sun)]" /> : null}
                  <button type="button" aria-expanded={!closed} onClick={() => setShut((old) => { const next = new Set(old); if (!next.delete(path)) next.add(path); return next; })} className="flex min-h-0! min-w-0 flex-1 items-center gap-1.5 text-left"><ChevronDown size={12} aria-hidden className={cn("shrink-0 text-[var(--dim)]", closed && "-rotate-90")} /><DevIcon path={path} size={15} /><b className="truncate font-semibold text-white">{nameOf(path)}</b><span className="truncate text-[12px] text-[var(--dim)]">{parentOf(path)}</span><span className="ml-auto text-[12px] text-[var(--dim)]">{count}</span></button>
                </div>
              );
            }
            const [{ path, line, column, text }] = row.hits;
            const start = Math.max(0, column - 1 - 60);
            const last = row.hits.at(-1)!;
            return (
              <button key={`${path}:${line}:${column}`} type="button" style={style} onClick={() => openFile(path, { line, column })} className={cn("absolute inset-x-0 flex min-h-0! items-center gap-3 overflow-hidden pr-3 pl-7 text-left hover:bg-[var(--t5)]", left.has(path) && replacing && "opacity-50")}>
                <span className="code w-9 shrink-0 text-right text-[11px] text-[var(--dim)]">{line}</span>
                <span className="code truncate text-[12px]">{start ? "…" : ""}{row.hits.map(({ column, length }, n) => { const from = n ? row.hits[n - 1].column - 1 + row.hits[n - 1].length : start, before = text.slice(from, column - 1), match = text.slice(column - 1, column - 1 + length); return <Fragment key={column}>{from ? before : before.trimStart()}{replacing ? <><del className="bg-[#5c2434] text-[#ffb3ad]">{match}</del><ins className="bg-[#1c4a34] text-[#a5dc86] no-underline">{replaced(match, how)}</ins></> : <mark className="bg-[#f5c93b55] text-white">{match}</mark>}</Fragment>; })}{text.slice(last.column - 1 + last.length)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
