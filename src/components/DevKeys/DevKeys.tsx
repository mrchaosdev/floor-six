import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk } from "@/dev/desk";
import { KEYS, type KeyId } from "@/dev/keys";
import { useSettings } from "@/dev/settings";
import { nameOf, parentOf } from "@/dev/tree";
import type { Found } from "@/dev/wire";
import { useCommands } from "./commands";

/** A line that can be pressed. */
type Item = { id: string; label: string; more?: string; key?: string; run: () => void };
const flat = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

/** Everything that can be done, by name. What you type also finds files. */
export function DevKeys({ onClose }: { onClose: () => void }) {
  const { words, link, project, openFile } = useDesk();
  const { keys: say } = words;
  const { keys } = useSettings();
  const commands = useCommands();
  const box = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const [files, setFiles] = useState<string[]>([]);
  useEffect(() => { box.current?.showModal(); }, []);
  useEffect(() => {
    const wanted = text.trim();
    if (!wanted) return setFiles([]);
    const stop = new AbortController();
    const timer = setTimeout(() => { link.call<Found>("GET", `/projects/${project.id}/find?q=${encodeURIComponent(wanted)}`, undefined, stop.signal).then(({ paths }) => { if (!stop.signal.aborted) setFiles(paths.slice(0, 30)); }, () => {}); }, 120);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [text, link, project.id]);

  const items = useMemo((): Item[] => {
    const wanted = flat(text).split(/\s+/).filter(Boolean);
    const some = commands.filter(({ label, also }) => { const all = flat(`${label} ${also ?? ""}`); return wanted.every((word) => all.includes(word)); });
    return [...some.map(({ id, label, key, more, run }): Item => ({ id, label, more, key: key && (keys[key as KeyId] ?? KEYS[key as KeyId] ?? key), run })), ...files.map((path): Item => ({ id: `file:${path}`, label: nameOf(path), more: parentOf(path) || " ", run: () => openFile(path) }))];
  }, [commands, files, text, keys, openFile]);
  useEffect(() => setAt(0), [text]);
  const now = Math.min(at, items.length - 1);
  useEffect(() => { list.current?.children[now]?.scrollIntoView({ block: "nearest" }); }, [now, items]);
  const go = (item: Item | undefined) => { if (!item) return; onClose(); item.run(); };
  const key = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const next = { ArrowDown: now + 1, ArrowUp: now - 1, PageDown: now + 10, PageUp: now - 10 }[event.key];
    if (next !== undefined) { event.preventDefault(); setAt(event.key.startsWith("Page") ? Math.max(0, Math.min(items.length - 1, next)) : (next + items.length) % Math.max(1, items.length)); }
    if (event.key === "Enter") { event.preventDefault(); go(items[now]); }
  };
  return (
    <dialog ref={box} aria-label={say.title} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} className="dev-keys mx-auto mt-[8vh] mb-auto max-h-[calc(70vh/var(--zoom))] w-[min(40rem,calc(100vw-1.5rem))] overflow-hidden border border-[var(--t3)] bg-[var(--t0)] text-[var(--t4)] shadow-2xl backdrop:bg-black/40">
      <div className="dev-keys-box flex max-h-[calc(70vh/var(--zoom))] flex-col">
        <div className="dev-keys-find relative flex-none border-b"><Search size={14} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-[var(--dim)]" /><input autoFocus value={text} onChange={(event) => setText(event.target.value)} onKeyDown={key} role="combobox" aria-expanded aria-controls="dev-keys-list" aria-activedescendant={items[now] ? `dev-keys-${now}` : undefined} aria-label={say.find} placeholder={say.find} spellCheck={false} className="h-10 w-full bg-transparent pr-3 pl-9 text-[14px] text-white outline-none! placeholder:text-[var(--dim)]" /></div>
        <ul ref={list} id="dev-keys-list" role="listbox" aria-label={say.title} className="min-h-0 flex-1 overflow-auto py-1">
          {items.map((item, n) => (
            <li key={item.id} id={`dev-keys-${n}`} role="option" aria-selected={n === now} onPointerMove={() => { if (n !== now) setAt(n); }} onClick={() => go(item)} className={cn("flex min-h-7 cursor-pointer items-center gap-2 px-3 pointer-coarse:min-h-11", n === now && "bg-[var(--t5)] text-white")}>
              <span className="truncate">{item.label}</span>{item.more ? <span className="min-w-0 truncate text-[12px] text-[var(--dim)]">{item.more}</span> : null}
              {item.key ? <kbd className="code ml-auto shrink-0 bg-[var(--t1)] px-1.5 text-[11px] text-[var(--t4)]">{item.key}</kbd> : null}
            </li>
          ))}
          {items.length ? null : <li className="px-3 py-1 text-[var(--dim)]">{say.none}</li>}
        </ul>
      </div>
    </dialog>
  );
}
