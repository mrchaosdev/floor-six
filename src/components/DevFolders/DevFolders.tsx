import { useEffect, useRef, useState } from "react";
import { CornerLeftUp, Folder as FolderSign, FolderGit2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DevWords } from "@/content/dev";
import type { Link } from "@/dev/client";
import { isWhole } from "@/dev/address";
import type { Folder, Folders } from "@/dev/wire";

type Props = { words: DevWords; link: Link; busy: boolean; /** What stands in the box above. The list follows it as far as there is such a folder. */ path: string; onPath: (path: string) => void; onShown: (path: string) => void; onOpen: (path: string) => void; onError: (error: unknown) => void };

/** The folders of this computer: a click goes in, so that nobody has to type a path. */
export function DevFolders({ words, link, busy, path, onPath, onShown, onOpen, onError }: Props) {
  const { folders: say } = words;
  const [shown, setShown] = useState<Folders | null>(null);
  const [places, setPlaces] = useState<Folder[]>([]);
  const turn = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  const look = async (wanted: string, clicked: boolean) => {
    const mine = ++turn.current;
    try {
      const found = await link.call<Folders>("GET", `/folders?path=${encodeURIComponent(wanted)}`);
      if (mine !== turn.current) return;
      setShown(found); onShown(found.path); list.current?.scrollTo(0, 0);
      if (found.places.length) setPlaces(found.places);
      if (clicked) onPath(found.path);
    } catch (error) { if (clicked) onError(error); }
  };
  // Half a path is no mistake while somebody is still typing, so only a click says that it went wrong.
  useEffect(() => {
    const wanted = path.trim().replace(/^"(.*)"$/, "$1");
    if (wanted && (!isWhole(wanted) || wanted === shown?.path)) return;
    if (!wanted && shown) return;
    const timer = setTimeout(() => void look(wanted, false), wanted ? 250 : 0);
    return () => clearTimeout(timer);
  }, [path]);
  const go = (to: string) => void look(to, true);

  return (
    <section aria-label={say.title} className="dev-folders mt-3 border bg-[var(--t1)]">
      <div className="dev-folders-places flex flex-wrap gap-1 border-b p-1.5">
        {places.map((one) => <button key={one.path} type="button" onClick={() => go(one.path)} title={one.path} aria-pressed={shown?.path === one.path} className={cn("px-2.5 py-1 hover:bg-[var(--t5)] hover:text-white", shown?.path === one.path && "bg-[var(--t5)] text-white")}>{one.name}</button>)}
      </div>
      <div className="dev-folders-at flex h-8 items-center border-b">
        <button type="button" disabled={!shown?.up} onClick={() => go(shown!.up!)} title={say.up} aria-label={say.up} className="icon ml-1.5"><CornerLeftUp size={14} aria-hidden /></button>
        <p role="status" className="code min-w-0 flex-1 truncate px-2 text-[12px] text-white">{shown?.path}</p>
      </div>
      <ul ref={list} className="grid h-44 content-start overflow-auto p-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {shown?.folders.map((one) => (
          <li key={one.path} className="group flex min-w-0 items-center hover:bg-[var(--t5)]">
            <button type="button" onClick={() => go(one.path)} title={one.path} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left group-hover:text-white">{one.git ? <FolderGit2 size={14} aria-hidden className="shrink-0 text-[var(--sun)]" /> : <FolderSign size={14} aria-hidden className="shrink-0 text-[var(--dim)]" />}<span className={cn("truncate", one.git && "font-semibold text-white")}>{one.name}</span>{one.git ? <span className="sr-only">, git</span> : null}</button>
            <button type="button" disabled={busy} onClick={() => onOpen(one.path)} aria-label={say.open(one.name)} className={cn("px-2.5 py-1 text-[var(--blue)] hover:underline", !one.git && "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100")}>{words.open.go}</button>
          </li>
        ))}
        {shown && !shown.folders.length ? <li className="px-2 py-1 text-[var(--dim)]">{say.none}</li> : null}
        {shown?.more ? <li className="px-2 py-1 text-[var(--dim)]">{say.more}</li> : null}
      </ul>
    </section>
  );
}
