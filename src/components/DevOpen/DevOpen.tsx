import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ban, Check, FlaskConical, FolderOpen, GitBranch, Hand, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DevWords } from "@/content/dev";
import type { Link } from "@/dev/client";
import { useMakers } from "@/dev/makers";
import { paneStyle, usePanes } from "@/dev/panes";
import type { Health, Project } from "@/dev/wire";
import type { Lang } from "@/team/jobs";
import { DevMakers } from "../DevMakers";
import { DevPanes } from "../DevPanes";
import { DevScene } from "../DevScene";

type Props = { words: DevWords; lang: Lang; link: Link; known: Project[]; onOpen: (project: Project) => void; onPractise: () => void; onError: (error: unknown) => void };

/** Which folder to work in, in the same desk as everything after it. Only a real server asks for this: the demo has one project. */
export function DevOpen({ words, lang, link, known, onOpen, onPractise, onError }: Props) {
  const { open: say } = words;
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Project[] | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  /** Opened, and there is something to say about it first. */
  const [found, setFound] = useState<Project | null>(null);
  const panes = usePanes();
  const makers = useMakers(link);
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => { link.call<Project[]>("GET", "/projects").then(setLast, (error) => { setLast([]); onError(error); }); link.call<Health>("GET", "/health").then(setHealth, () => {}); }, [link, onError]);
  useEffect(() => { start.current?.focus(); }, [found]);
  const go = async (wanted: string) => {
    setBusy(true);
    try {
      const project = await link.call<Project>("POST", "/projects", { path: wanted });
      if (!project.git) { setPath(project.path); setFound(project); } else onOpen(project);
    } catch (error) { onError(error); }
    setBusy(false);
  };
  // The newest word about a project wins, and one that was just opened belongs in the list as well.
  const all = [...(last ?? []).map((one) => known.find(({ id }) => id === one.id) ?? one), ...known.filter(({ id }) => last && !last.some((one) => one.id === id))];
  const git = (project: Project) => (project.git ? <span className="flex items-center gap-1 whitespace-nowrap text-[var(--dim)]"><GitBranch size={12} aria-hidden />{project.git.branch ?? words.top.noBranch}{project.git.dirty ? <b title={words.top.dirty(project.git.dirty)} className="font-semibold text-[var(--sun)]">±{project.git.dirty}</b> : null}</span> : <span className="text-[var(--dim)]">{words.top.noGit}</span>);
  const rule = (Icon: typeof Check, look: string, title: string, lines: string[]): ReactNode => <div className="dev-open-rule"><h3 className="flex items-center gap-1.5 font-semibold text-white"><Icon size={13} aria-hidden className={look} />{title}</h3><ul className="mt-1 grid gap-1">{lines.map((line) => <li key={line}>{line}</li>)}</ul></div>;
  const need = (what: string, where: string) => <p className="flex gap-2 text-[#ffe3a1]"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /><span>{what} <a href={where} target="_blank" rel="noreferrer" className="text-[var(--blue)] underline">{words.practice.get}</a></span></p>;
  const Shield = health?.sandbox.available ? ShieldCheck : ShieldAlert;

  return (
    <main style={paneStyle({ ...panes, hidden: [] })} className="dev-open grid min-h-0 flex-1 max-lg:content-start max-lg:overflow-auto lg:grid-cols-[var(--pane-left)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_var(--pane-below)]">
      <aside aria-label={say.last} className="dev-open-last relative flex min-h-0 flex-col max-lg:row-start-2 max-lg:border-t lg:row-span-2 lg:border-r">
        <DevPanes id="left" words={words} />
        <h2 className="head">{say.last}</h2>
        <ul className="min-h-0 flex-1 overflow-auto pb-2">
          {all.map((one) => <li key={one.id}><button type="button" disabled={busy} title={one.path} onClick={() => void go(one.path)} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-1.5 text-left hover:bg-[var(--t5)]"><FolderOpen size={14} aria-hidden className="text-[var(--sun)]" /><b className="truncate font-semibold text-white">{one.name}</b>{git(one)}<span dir="rtl" className="code col-span-2 col-start-2 truncate text-left text-[11.5px] text-[var(--dim)]"><bdi>{one.path}</bdi></span></button></li>)}
          {last && !all.length ? <li className="px-3 py-1 text-[var(--dim)]">{say.first}</li> : null}
        </ul>
        <section aria-label={say.server} className="dev-open-server flex-none border-t">
        <h2 className="head">{say.server}</h2>
        {health ? (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-3 [&_dt]:text-[var(--dim)]">
            <dt>{say.version}</dt><dd className="code text-[12px]">{health.version}</dd>
            <dt>{say.address}</dt><dd className="code text-[12px]">{location.host}</dd>
          </dl>
        ) : null}
        {health ? <p className="mt-2 flex gap-2 px-3"><Shield size={14} aria-hidden className={cn("mt-0.5 shrink-0", health.sandbox.available ? "text-[var(--green)]" : "text-[var(--sun)]")} /><span>{health.sandbox.available ? (health.sandbox.network ? say.offline : say.locked) : say.unlocked}</span></p> : null}
        <p className="mt-2 px-3 pb-3 text-[var(--dim)]">{say.local}</p>
      </section>
      </aside>

      <section aria-label={say.title} className="dev-open-middle flex min-w-0 flex-col lg:min-h-0 lg:overflow-auto">
        <div className="dev-open-where flex-none border-b px-5 py-4">
          <h2 className="text-[17px] font-semibold text-white">{say.title}</h2>
          <form className="dev-open-form mt-2.5 flex gap-2" onSubmit={(event) => { event.preventDefault(); if (path.trim()) void go(path.trim().replace(/^"(.*)"$/, "$1")); }}>
            <input value={path} autoFocus onChange={(event) => { setPath(event.target.value); setFound(null); }} aria-label={say.path} placeholder={say.path} spellCheck={false} className="field code min-w-0 flex-1 py-1.5" />
            <button type="submit" disabled={busy || !path.trim()} className={cn(found ? "soft" : "key", "px-5")}>{say.go}</button>
          </form>
          <p className="mt-1.5 text-[12px] text-[var(--dim)]">{health?.os === "macos" ? say.howMac : say.how}</p>
        </div>
        {found ? (
          <div role="alert" className="dev-open-found flex-none border-b bg-[#2b2a1c] px-5 py-4">
            <p className="flex items-center gap-3"><b className="text-[15px] font-semibold text-white">{found.name}</b>{git(found)}<span className="text-[var(--dim)]">{found.languages.join(", ")}</span></p>
            <p className="mt-1.5 flex gap-2 text-[#ffe3a1]"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /><span className="max-w-[75ch]">{say.noGit}</span></p>
            <div className="dev-open-keys mt-3 flex gap-2"><button ref={start} type="button" onClick={() => onOpen(found)} className="key">{say.anyway}</button><button type="button" onClick={() => setFound(null)} className="soft">{say.other}</button></div>
          </div>
        ) : null}
        <div className="dev-open-start grid flex-none border-b xl:grid-cols-[minmax(17rem,1fr)_minmax(0,2.6fr)]">
          <section aria-label={words.practice.title} className="dev-open-practice grid content-start justify-items-start gap-2 px-5 py-4 max-xl:border-b xl:border-r">
            <h2 className="text-[15px] font-semibold text-white">{words.practice.title}</h2>
            <p>{words.practice.what}</p>
            <button type="button" onClick={onPractise} disabled={health?.git === false} className="key"><FlaskConical size={13} aria-hidden />{words.practice.go}</button>
            {health && !health.git ? need(words.practice.noGit, "https://git-scm.com/downloads") : null}
            {health && !health.node ? need(words.practice.noNode, "https://nodejs.org/en/download") : null}
          </section>
          <section aria-label={words.makers.title} className="dev-open-makers min-w-0 px-5 py-4"><h2 className="mb-3 text-[15px] font-semibold text-white">{words.makers.title}</h2><DevMakers {...{ words, lang, link }} desk={makers} /></section>
        </div>
        <div className="dev-open-rules flex-none px-5 py-4">
          <p className="max-w-[110ch] text-[14px] text-white">{say.what}</p>
          {health ? <p className="mt-1.5 flex max-w-[110ch] gap-2 text-[#ffe3a1]"><ShieldAlert size={14} aria-hidden className="mt-1 shrink-0" /><span>{say.practice}</span></p> : null}
          <div className="dev-open-three mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-3">
            {rule(Check, "text-[var(--green)]", say.alone, say.aloneList)}
            {rule(Hand, "text-[var(--sun)]", say.asks, say.asksList)}
            {rule(Ban, "text-[var(--red)]", say.never, say.neverList)}
          </div>
        </div>
        <div className="dev-open-field relative min-h-52 flex-1 border-t"><DevScene book={null} words={words} /></div>
      </section>

      <section aria-label={words.terminal.title} className="dev-open-terminal relative min-h-0 border-t bg-[var(--t1)] max-lg:hidden">
        <DevPanes id="below" words={words} />
        <h2 className="head">{words.terminal.title}</h2>
        <p className="code px-3 text-[12.5px]"><span className="text-[var(--sun)]">{path.trim() || "~"}</span> <span className="text-[var(--dim)]">$ {say.terminal}</span></p>
      </section>
    </main>
  );
}
