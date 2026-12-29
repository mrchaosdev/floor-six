import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { Braces, ChevronRight, File, FileCode2, FileText, Folder, FolderOpen, FolderPlus, FilePlus2, Image, Link2, ListCollapse, Pencil, Search, Trash2, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { rowTall, useDesk, useRows } from "@/dev/desk";
import { nameOf, parentOf, type Row } from "@/dev/tree";
import type { Entry, EntryKind, Found, GitMark } from "@/dev/wire";

const LETTER: Record<GitMark, [string, string]> = { added: ["A", "text-[var(--green)]"], changed: ["M", "text-[var(--sun)]"], deleted: ["D", "text-[var(--red)]"], renamed: ["R", "text-[var(--blue)]"], untracked: ["U", "text-[var(--green)]"], conflict: ["!", "text-[var(--red)]"] };
const KINDS: [RegExp, LucideIcon, string][] = [
  [/\.(json|ya?ml|toml|lock|env|ini)$|^\.[a-z]+(ignore|rc)$/i, Braces, "text-[#d9b36c]"], [/\.(md|txt|rst|adoc)$/i, FileText, "text-[var(--blue)]"], [/\.(png|jpe?g|gif|svg|webp|ico|avif)$/i, Image, "text-[#d79bff]"],
  [/\.(test|spec)\.[a-z]+$/i, FileCode2, "text-[var(--green)]"], [/\.[a-z0-9]+$/i, FileCode2, "text-[var(--dim)]"],
];
const iconOf = (name: string): [LucideIcon, string] => { const [, icon, color] = KINDS.find(([like]) => like.test(name)) ?? [null, File, "text-[var(--dim)]"]; return [icon, color]; };

/** A name being typed: a new one in a folder, or another one for something that is there. */
type Typing = { kind: EntryKind; folder: string; old: Entry | null };
type Line = { row: Row; typing?: undefined } | { row?: undefined; typing: Typing; depth: number };

/** The files of the project. Only the rows you can see are drawn, so it does not matter how many there are. */
export function DevTree({ at, head }: { at: string | null; head: ReactNode }) {
  const { tree, docs, words, link, project, tell, say: speak, ask, openFile, moved, trashed } = useDesk();
  const { tree: say } = words;
  const state = useSyncExternalStore(tree.subscribe, tree.get);
  const box = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<string | null>(at);
  const [typing, setTyping] = useState<Typing | null>(null);
  const [filter, setFilter] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [tall] = useState(rowTall);

  // What you look at in the middle is chosen here too, once it can be seen.
  useEffect(() => { if (at) { setChosen(at); void tree.reveal(at); } }, [at, tree]);

  useEffect(() => {
    const wanted = filter.trim();
    if (!wanted) return setFound(null);
    let live = true;
    const timer = setTimeout(() => { link.call<Found>("GET", `/projects/${project.id}/find?q=${encodeURIComponent(wanted)}`).then((all) => { if (live) { setFound(all); if (box.current) box.current.scrollTop = 0; } }, tell); }, 150);
    return () => { live = false; clearTimeout(timer); };
  }, [filter, link, project.id, tell]);

  const lines = useMemo((): Line[] => {
    if (found) return found.paths.map((path, n) => ({ row: { entry: { name: nameOf(path), path, kind: "file", size: 0, git: null }, depth: 0, open: false, at: n + 1, of: found.paths.length } }));
    const all: Line[] = state.rows.map((row) => (typing?.old?.path === row.entry.path ? { typing, depth: row.depth } : { row }));
    if (typing && !typing.old) {
      const above = state.rows.findIndex(({ entry }) => entry.path === typing.folder);
      all.splice(above + 1, 0, { typing, depth: above < 0 ? 0 : state.rows[above].depth + 1 });
    }
    return all;
  }, [state, found, typing]);

  const { from, to } = useRows(box, lines.length, tall);
  const place = lines.findIndex(({ row }) => row?.entry.path === chosen);
  const here = lines[place]?.row;
  const look = (n: number) => {
    const host = box.current;
    if (!host || n < 0) return;
    if (n * tall < host.scrollTop) host.scrollTop = n * tall;
    else if ((n + 1) * tall > host.scrollTop + host.clientHeight) host.scrollTop = (n + 1) * tall - host.clientHeight;
  };
  // A row that was just opened from elsewhere comes into view.
  const shown = useRef<string | null>(null);
  useEffect(() => { if (at && place >= 0 && chosen === at && shown.current !== at) { shown.current = at; look(place); } });

  const go = (n: number) => { const next = lines[Math.max(0, Math.min(lines.length - 1, n))]?.row; if (next) { setChosen(next.entry.path); look(lines.findIndex(({ row }) => row === next)); } };
  const press = ({ entry }: Row) => { setChosen(entry.path); if (entry.kind === "folder") tree.toggle(entry.path); else openFile(entry.path); };

  const begin = async (kind: EntryKind) => {
    setFilter(""); setFound(null);
    const folder = here ? (here.entry.kind === "folder" ? here.entry.path : parentOf(here.entry.path)) : "";
    if (folder) await tree.open(folder);
    setTyping({ kind, folder, old: null });
    look(lines.findIndex(({ row }) => row?.entry.path === folder) + 1);
  };
  const finish = async (name: string) => {
    if (!typing) return;
    const { kind, folder, old } = typing;
    setTyping(null);
    box.current?.focus();
    if (!name.trim() || name === old?.name) return;
    const names = name.trim().replaceAll("\\", "/").split("/");
    if (names.some((one) => !one || /[:*?"<>|]/.test(one))) return speak(say.badName);
    const path = [folder, ...names].filter(Boolean).join("/");
    try {
      if (old) { await link.call("POST", `/projects/${project.id}/entries/move`, { from: old.path, to: path }); tree.moved(old.path, path); moved(old.path, path); }
      else { await link.call("POST", `/projects/${project.id}/entries`, { path, kind }); if (kind === "file") openFile(path); }
      setChosen(path);
    } catch (error) { tell(error); }
  };
  const remove = async (entry: Entry) => {
    const text = [entry.kind === "folder" ? say.removeFolder : say.removeText, docs.dirty().some((path) => path === entry.path || path.startsWith(`${entry.path}/`)) ? words.middle.closeText : ""].filter(Boolean).join(" ");
    const answer = await ask({ title: say.removeAsk(entry.name), text: link.demo ? say.removeDemo : text, answers: [{ id: "no", label: words.middle.cancel }, { id: "yes", label: say.remove, look: "danger" }] });
    box.current?.focus();
    if (answer !== "yes") return;
    try { await link.call("POST", `/projects/${project.id}/entries/trash`, { path: entry.path }); go(place > 0 ? place - 1 : 1); trashed(entry.path); } catch (error) { tell(error); }
  };

  const typed = useRef({ text: "", at: 0 });
  const key = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const row = here;
    const page = Math.max(1, Math.floor((box.current?.clientHeight ?? 0) / tall) - 1);
    const act: Record<string, () => void> = {
      ArrowDown: () => go(place + 1), ArrowUp: () => go(place < 0 ? 0 : place - 1), PageDown: () => go(place + page), PageUp: () => go(place - page), Home: () => go(0), End: () => go(lines.length - 1),
      ArrowRight: () => { if (row?.entry.kind !== "folder") return; if (row.open) go(place + 1); else void tree.open(row.entry.path); },
      ArrowLeft: () => { if (!row) return; if (row.open) tree.shut(row.entry.path); else { const up = lines.findIndex((line) => line.row?.entry.path === parentOf(row.entry.path)); if (up >= 0) go(up); } },
      Enter: () => { if (row) press(row); }, " ": () => { if (row) press(row); },
      F2: () => { if (row && !found) setTyping({ kind: row.entry.kind, folder: parentOf(row.entry.path), old: row.entry }); },
      Delete: () => { if (row) void remove(row.entry); },
    };
    if (act[event.key]) { event.preventDefault(); act[event.key](); return; }
    if (event.key.length !== 1) return;
    // Letters go to the next name that starts with them.
    const now = Date.now();
    const text = (now - typed.current.at < 700 ? typed.current.text : "") + event.key.toLowerCase();
    typed.current = { text, at: now };
    const start = text.length > 1 ? place : place + 1;
    const n = lines.findIndex((_, i) => lines[(start + i) % lines.length]?.row?.entry.name.toLowerCase().startsWith(text));
    if (n >= 0) go((start + n) % lines.length);
  };

  return (
    <section aria-label={say.title} className="dev-tree flex min-h-0 flex-1 flex-col">
      <div className="dev-tree-head head">
        {head}
        <button type="button" onClick={() => void begin("file")} title={say.file} aria-label={say.file} className="icon"><FilePlus2 size={14} /></button>
        <button type="button" onClick={() => void begin("folder")} title={say.folder} aria-label={say.folder} className="icon"><FolderPlus size={14} /></button>
        <button type="button" onClick={() => tree.shutAll()} title={say.shut} aria-label={say.shut} className="icon"><ListCollapse size={14} /></button>
      </div>
      <div className="dev-tree-filter relative mx-2 mb-1">
        <Search size={13} aria-hidden className="absolute top-1/2 left-2 -translate-y-1/2 text-[var(--dim)]" />
        <input value={filter} onChange={(event) => setFilter(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setFilter(""); if (event.key === "ArrowDown") { event.preventDefault(); box.current?.focus(); go(0); } if (event.key === "Enter" && found?.paths[0]) openFile(found.paths[0]); }} aria-label={say.filter} placeholder={say.filter} spellCheck={false} className="field w-full pl-7" />
        {filter ? <button type="button" onClick={() => setFilter("")} aria-label={say.clear} title={say.clear} className="icon absolute top-1/2 right-0 -translate-y-1/2"><X size={13} /></button> : null}
      </div>
      <div ref={box} role="tree" aria-label={say.title} tabIndex={0} aria-activedescendant={here ? `dev-tree-${place}` : undefined} onKeyDown={key} className="dev-tree-list group/tree relative min-h-0 flex-1 overflow-auto">
        <div role="presentation" className="dev-tree-space relative" style={{ height: lines.length * tall }}>
          {lines.slice(from, to).map((line, i) => {
            const n = from + i;
            const style = { top: n * tall, height: tall, paddingLeft: 8 + (line.row ? line.row.depth : line.depth) * 14 };
            if (!line.row) return <div key="typing" role="presentation" className="dev-tree-typing absolute inset-x-0 flex items-center pr-2" style={style}><NameField first={line.typing.old?.name ?? ""} label={line.typing.old ? say.rename : line.typing.kind === "folder" ? say.folder : say.file} onDone={(name) => void finish(name)} /></div>;
            const { row } = line;
            const { entry, open } = row;
            const [Icon, color] = entry.kind === "folder" ? [open ? FolderOpen : Folder, "text-[var(--t4)]"] as const : entry.kind === "link" ? [Link2, "text-[var(--dim)]"] as const : iconOf(entry.name);
            const mark = entry.git ? LETTER[entry.git] : null;
            const folder = found ? parentOf(entry.path) : "";
            return (
              <div
                key={entry.path} id={`dev-tree-${n}`} role="treeitem" aria-level={row.depth + 1} aria-setsize={row.of} aria-posinset={row.at} aria-expanded={entry.kind === "folder" ? open : undefined} aria-selected={chosen === entry.path}
                onClick={() => press(row)} title={entry.path}
                className={cn("dev-tree-row group absolute inset-x-0 flex cursor-pointer items-center gap-1.5 pr-3 whitespace-nowrap hover:bg-[var(--t5)]", chosen === entry.path && "bg-[var(--t5)] text-white group-focus-visible/tree:shadow-[inset_0_0_0_1px_var(--sun)]")} style={style}
              >
                {found ? null : <ChevronRight size={12} aria-hidden className={cn("shrink-0 text-[var(--dim)]", open && "rotate-90", entry.kind !== "folder" && "invisible")} />}
                <Icon size={14} aria-hidden className={cn("shrink-0", color)} />
                <span className={cn("truncate", mark && mark[1], entry.git === "deleted" && "line-through")}>{entry.name}</span>
                {folder ? <span className="truncate text-[12px] text-[var(--dim)]">{folder}</span> : null}
                <span className="ml-auto flex shrink-0 items-center">
                  {found ? null : <span className="flex opacity-0 group-hover:opacity-100 max-lg:opacity-100">
                    <button type="button" tabIndex={-1} onClick={(event) => { event.stopPropagation(); setChosen(entry.path); setTyping({ kind: entry.kind, folder: parentOf(entry.path), old: entry }); }} title={`${say.rename} (F2)`} aria-label={`${say.rename} ${entry.name}`} className="icon hover:bg-[var(--t2)]"><Pencil size={12} /></button>
                    <button type="button" tabIndex={-1} onClick={(event) => { event.stopPropagation(); setChosen(entry.path); void remove(entry); }} title={`${say.remove} (Delete)`} aria-label={`${say.remove} ${entry.name}`} className="icon hover:bg-[var(--t2)] hover:text-[var(--red)]"><Trash2 size={12} /></button>
                  </span>}
                  {entry.git && mark ? <span title={say.marks[entry.git]} className={cn("w-4 text-center text-[12px] font-bold", mark[1])}>{entry.kind === "folder" ? "•" : mark[0]}<span className="sr-only"> {say.marks[entry.git]}</span></span> : null}
                </span>
              </div>
            );
          })}
        </div>
        {found && !found.paths.length ? <p className="px-3 py-1 text-[var(--dim)]">{say.none}</p> : null}
        {!found && state.ready && !lines.length ? <p className="px-3 py-1 text-[var(--dim)]">{say.empty}</p> : null}
        {found?.cut || (!found && state.cut.size) ? <p className="px-3 py-1 text-[var(--dim)]">{found ? say.moreFound : say.more}</p> : null}
      </div>
    </section>
  );
}

function NameField({ first, label, onDone }: { first: string; label: string; onDone: (name: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const over = useRef(false);
  const done = (name: string) => { if (!over.current) { over.current = true; onDone(name); } };
  // The name without its ending is what mostly changes.
  useEffect(() => { input.current?.focus(); input.current?.setSelectionRange(0, first.lastIndexOf(".") > 0 ? first.lastIndexOf(".") : first.length); }, [first]);
  return <input ref={input} defaultValue={first} aria-label={label} spellCheck={false} onBlur={(event) => done(event.target.value)} onKeyDown={(event) => { event.stopPropagation(); if (event.nativeEvent.isComposing) return; if (event.key === "Enter") done(event.currentTarget.value); if (event.key === "Escape") done(""); }} className="field ml-[18px] w-full border-[var(--sun)] py-0" />;
}
