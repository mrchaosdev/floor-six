import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, GitBranch, Plus, RotateCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { ago, rowTall, useDesk, useRows } from "@/dev/desk";
import { inkOf } from "@/dev/faces";
import { usePanes } from "@/dev/panes";
import { errorOf, type DevError } from "@/dev/client";
import { nameOf, parentOf } from "@/dev/tree";
import type { Agent, GitFile, GitLog, GitStatus } from "@/dev/wire";
import { DevHint } from "../DevHint";
import { DevPanes } from "../DevPanes";
import { MARK } from "../DevDiff/mark";

type Whose = { file: GitFile; agent: Agent | null; me: boolean };

/** What changed in the project and is not committed yet: yours, and what came from agents. */
export function DevGit() {
  const { link, project, store, book, books, docs, words, lang, tell, open, tree } = useDesk();
  const { git: say } = words;
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [log, setLog] = useState<GitLog | null>(null);
  const [none, setNone] = useState(!project.git);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [naming, setNaming] = useState(false);
  const { sizes } = usePanes();
  const [shut, setShut] = useState(() => innerHeight < 800);
  const git = useCallback(<T,>(what: string, body?: unknown) => link.call<T>("POST", `/projects/${project.id}/git/${what}`, body), [link, project.id]);

  const turn = useRef(0);
  const read = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const [now, past] = await Promise.all([git<GitStatus>("status"), git<GitLog>("log", { path: null, limit: 20 }).catch(() => null)]);
      if (mine === turn.current) { setStatus(now); setLog(past); setNone(false); }
    } catch (error) { const { code } = errorOf(error) as DevError; if (code === "noGit") { setNone(true); setStatus(null); } else if (code !== "offline") tell(error); }
  }, [git, tell]);
  useEffect(() => {
    void read();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => void read(), 250); };
    const stop = store.hear(({ body }) => { if ((body.kind === "disk" && (!body.project || body.project === project.id)) || (body.kind === "project" && body.project.id === project.id)) soon(); });
    // Whoever was away may have used git somewhere else.
    window.addEventListener("focus", soon);
    return () => { stop(); clearTimeout(timer); window.removeEventListener("focus", soon); };
  }, [read, store, project.id]);

  const run = async (what: string, body: unknown) => {
    setBusy(true);
    try { setStatus(await git<GitStatus>(what, body)); if (what === "commit" || what === "switch") { void read(); tree.again(); } return true; } catch (error) { tell(error); return false; } finally { setBusy(false); }
  };

  /** Who changed what since the last commit. A file you saved after an agent brought it in is from both. */
  const last = log?.commits[0]?.at ?? 0;
  const files = useMemo(() => {
    const came = new Map<string, { agent: Agent; at: number }>();
    for (const book of books) {
      const at = book.job.state === "accepted" ? book.log.findLast(({ body }) => body.kind === "job" && body.job.state === "accepted")?.at ?? 0 : 0;
      // Git counts in whole seconds.
      if (at + 1000 < last || !at) continue;
      for (const agent of book.agents) for (const { path } of book.files[agent.id]?.files ?? []) came.set(path, { agent, at });
    }
    return (status?.files ?? []).map((file): Whose => { const from = came.get(file.path); return { file, agent: from?.agent ?? null, me: !from || (docs.savedAt(file.path) ?? 0) > from.at }; });
  }, [status, books, last, docs]);
  const groups = [[say.mine, files.filter(({ agent }) => !agent)], [say.agents, files.filter(({ agent }) => agent)]] as const;
  // A build can change thousands of files. Only the rows you can see are drawn. The name of a group is as good as a row.
  const list = useRef<HTMLDivElement>(null);
  const [tall] = useState(rowTall);
  const { from: first, to: end } = useRows(list, files.length + groups.length, tall);
  const seen = (all: Whose[], above: number) => { const a = Math.min(all.length, Math.max(0, first - above)); return [a, Math.min(all.length, Math.max(a, end - above))] as const; };
  const staged = files.filter(({ file }) => file.staged);
  const commit = async () => { if (text.trim() && staged.length && await run("commit", { message: text.trim() })) setText(""); };

  return (
    <section aria-label={say.title} className="dev-git relative flex min-h-0 flex-none flex-col border-t" style={shut ? undefined : { [sizes.git ? "height" : "maxHeight"]: "var(--pane-git)" }}>
      {shut ? null : <DevPanes id="git" words={words} />}
      <div className="dev-git-head head">
        <button type="button" data-part="git" aria-expanded={!shut} onClick={() => setShut(!shut)} className="flex h-full items-center gap-1.5"><ChevronDown size={13} aria-hidden className={cn("text-[var(--dim)]", shut && "-rotate-90")} />{say.title}{files.length ? <span className="font-medium text-[var(--sun)]">±{files.length}</span> : null}</button>
        <DevHint about="git" words={words} />
        {status ? (naming ? (
          <form onSubmit={(event) => { event.preventDefault(); const branch = String(new FormData(event.currentTarget).get("branch") ?? "").trim(); if (branch) void run("switch", { branch, create: true }).then((done) => { if (done) setNaming(false); }); }} className="dev-git-new ml-auto flex min-w-0 flex-1 items-center pl-2">
            <input name="branch" autoFocus aria-label={say.newBranch} placeholder={say.newBranch} spellCheck={false} onKeyDown={(event) => { if (event.key === "Escape") setNaming(false); }} className="field code h-[24px] w-full py-0 text-[12px]" />
            <button type="submit" title={say.make} aria-label={say.make} className="icon"><Check size={13} /></button>
          </form>
        ) : (
          <span className="ml-auto flex min-w-0 items-center">
            <GitBranch size={12} aria-hidden className="shrink-0 text-[var(--dim)]" />
            <select value={status.branch ?? ""} disabled={busy} onChange={(event) => void run("switch", { branch: event.target.value, create: false })} aria-label={say.branch} className="code min-w-0 bg-transparent px-1 text-[12px] font-normal hover:text-white [&_option]:bg-[var(--t1)]">{status.branch === null ? <option value="">{words.top.noBranch}</option> : null}{status.branches.map((name) => <option key={name}>{name}</option>)}</select>
            {status.ahead || status.behind ? <span title={say.apart(status.ahead, status.behind)} className="text-[12px] font-normal whitespace-nowrap text-[var(--dim)]">{status.ahead ? `↑${status.ahead}` : ""}{status.behind ? `↓${status.behind}` : ""}</span> : null}
            <button type="button" onClick={() => setNaming(true)} title={say.newBranch} aria-label={say.newBranch} className="icon"><Plus size={13} /></button>
            <button type="button" onClick={() => void read()} title={say.again} aria-label={say.again} className="icon"><RotateCw size={12} /></button>
          </span>
        )) : null}
      </div>
      {shut ? null : none ? <p className="px-3 text-[var(--dim)]">{words.errors.noGit.join(" ")}</p> : (
        <>
          {files.length ? (
            <form onSubmit={(event) => { event.preventDefault(); void commit(); }} className="dev-git-commit flex flex-none items-stretch gap-1.5 px-3 pb-2">
              <textarea value={text} rows={1} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void commit(); } }} aria-label={say.message} placeholder={staged.length ? say.message : say.pickFirst} className="field max-h-24 flex-1 resize-none [field-sizing:content]" />
              <button type="submit" disabled={busy || !text.trim() || !staged.length} title={say.howCommit} className="key">{say.commit}{staged.length ? ` ${staged.length}` : ""}</button>
            </form>
          ) : null}
          <div ref={list} className="dev-git-lists min-h-0 flex-1 overflow-auto pb-2">
            {groups.map(([name, all], n) => { const [a, b] = seen(all, n ? groups[0][1].length + 1 : 0); return all.length ? (
              <div key={name} className="dev-git-group">
                <label className="flex items-center gap-2 px-3 py-1 text-[12px] text-[var(--dim)]"><Tick files={all} busy={busy} label={`${say.pickAll}: ${name}`} onPick={(on) => void run(on ? "stage" : "unstage", { paths: all.map(({ file }) => file.path) })} />{name} <span className="ml-auto">{all.length}</span></label>
                <ul style={{ paddingTop: a * tall, paddingBottom: (all.length - b) * tall }}>
                  {all.slice(a, b).map((one, i) => {
                    const { file: { path, from, staged, unstaged }, agent, me } = one;
                    const [letter, color] = MARK[unstaged ?? staged ?? "changed"];
                    return (
                      <li key={path} aria-setsize={all.length} aria-posinset={a + i + 1} style={{ height: tall }} className="flex items-center gap-2 pr-3 pl-3 hover:bg-[var(--t5)]">
                        <Tick files={[one]} busy={busy} label={say.pick(nameOf(path))} onPick={(on) => void run(on ? "stage" : "unstage", { paths: from ? [path, from] : [path] })} />
                        <button type="button" onClick={() => open(`git:${path}`)} title={from ? `${from} → ${path}` : path} className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left hover:text-white">
                          <span className="truncate">{nameOf(path)}</span><span className="min-w-0 flex-1 truncate text-[11px] text-[var(--dim)]">{parentOf(path)}</span>
                          {agent ? <span className="shrink-0 text-[12px]"><b className="font-semibold" style={{ color: inkOf(agent) }}>{agent.name}</b>{me ? ` ${say.andYou}` : ""}</span> : null}
                          <span title={words.tree.marks[unstaged ?? staged ?? "changed"]} className={cn("w-3 shrink-0 text-center text-[12px] font-bold", color)}>{letter}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null; })}
            {log?.commits.length ? <h3 className="px-3 pt-2 pb-0.5 text-[12px] text-[var(--dim)]">{files.length ? say.before : say.clean}</h3> : null}
            {/* Before the first job the log tells the rest of the story. */}
            <ul>{(book ? log?.commits : log?.commits.slice(0, 1))?.map(({ id, subject, author, at }) => <li key={id} title={`${id.slice(0, 8)} · ${author}`} className="flex items-baseline gap-2 px-3 py-0.5"><span className="code text-[11px] text-[var(--dim)]">{id.slice(0, 7)}</span><span className="min-w-0 flex-1 truncate">{subject}</span><span className="shrink-0 text-[11px] text-[var(--dim)]">{ago(at, lang)}</span></li>)}</ul>
          </div>
        </>
      )}
    </section>
  );
}

/** In the next commit, not in it, or partly. */
function Tick({ files, busy, label, onPick }: { files: Whose[]; busy: boolean; label: string; onPick: (on: boolean) => void }) {
  const box = useRef<HTMLInputElement>(null);
  const all = files.every(({ file }) => file.staged && !file.unstaged);
  const some = files.some(({ file }) => file.staged);
  useEffect(() => { if (box.current) box.current.indeterminate = some && !all; });
  return <input ref={box} type="checkbox" checked={all} disabled={busy} aria-label={label} title={label} onChange={() => onPick(!all)} className="shrink-0 accent-[var(--sun)]" />;
}
