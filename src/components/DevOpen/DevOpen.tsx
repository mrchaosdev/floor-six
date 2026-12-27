import { useEffect, useState } from "react";
import { FolderOpen } from "lucide-react";
import type { DevWords } from "@/content/dev";
import type { Link } from "@/dev/client";
import type { Project } from "@/dev/wire";

/** Which folder to work in. Only a real server asks for this: the demo has one project. */
export function DevOpen({ words, link, known, onOpen, onError }: { words: DevWords; link: Link; known: Project[]; onOpen: (project: Project) => void; onError: (error: unknown) => void }) {
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Project[]>([]);
  useEffect(() => { link.call<Project[]>("GET", "/projects").then(setLast, onError); }, [link, onError]);
  const go = async (wanted: string) => { setBusy(true); try { onOpen(await link.call<Project>("POST", "/projects", { path: wanted })); } catch (error) { onError(error); } setBusy(false); };
  const all = [...last, ...known.filter(({ id }) => !last.some((one) => one.id === id))];
  const { open } = words;
  return (
    <main className="dev-open grid min-h-0 flex-1 content-center justify-items-center overflow-auto p-6">
      <div className="dev-open-box w-full max-w-xl">
        <h2 className="text-lg font-semibold text-white">{open.title}</h2>
        <p className="mt-1 text-[var(--dim)]">{open.what}</p>
        <form className="dev-open-form mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); if (path.trim()) void go(path.trim()); }}>
          <input value={path} onChange={(event) => setPath(event.target.value)} aria-label={open.path} placeholder={open.path} spellCheck={false} className="field code flex-1" />
          <button type="submit" disabled={busy || !path.trim()} className="key">{open.go}</button>
        </form>
        {all.length ? <h3 className="mt-6 font-semibold text-white">{open.last}</h3> : null}
        <ul className="mt-1">{all.map((one) => <li key={one.id}><button type="button" disabled={busy} onClick={() => void go(one.path)} className="flex w-full items-center gap-3 px-2 py-1.5 text-left hover:bg-[var(--t5)]"><FolderOpen size={15} aria-hidden className="shrink-0 text-[var(--sun)]" /><b className="font-semibold text-white">{one.name}</b><span className="code truncate text-[12px] text-[var(--dim)]">{one.path}</span></button></li>)}</ul>
      </div>
    </main>
  );
}
