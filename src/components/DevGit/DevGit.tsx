import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, GitBranch, Plus, RotateCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { ago, rowTall, useDesk, useRows } from "@/dev/desk";
import { inkOf } from "@/dev/faces";
import { errorOf, type DevError } from "@/dev/client";
import { nameOf, parentOf } from "@/dev/tree";
import type { Agent, GitFile, GitLog, GitStatus } from "@/dev/wire";
import { DevHint } from "../DevHint";
import { DevIcon } from "../DevIcon";
import { DevWho } from "./DevWho";
import { MARK } from "../DevDiff/mark";

/** What the server says then. */
const NAMELESS = "Git does not know who you are yet.";

type Whose = { file: GitFile; agent: Agent | null; me: boolean };

/** What changed in the project and is not committed yet: yours, and what came from agents. */
export function DevGit({ head }: { head: ReactNode }) {
  const { link, project, store, books, docs, words, lang, tell, open, tree, message: text, setMessage: setText, onCommit } = useDesk();
  const { git: say } = words;
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [log, setLog] = useState<GitLog | null>(null);
  const [none, setNone] = useState(!project.git);
  const [busy, setBusy] = useState(false);
  const [naming, setNaming] = useState(false);
  /** A commit was refused because git has no name to write on it. */
  const [nameless, setNameless] = useState(false);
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
    try { setStatus(await git<GitStatus>(what, body)); if (what === "commit" || what === "switch") { void read(); tree.again(); } return true; } catch (error) { if (errorOf(error).message === NAMELESS) setNameless(true); else tell(error); return false; } finally { setBusy(false); }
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
  const commit = async () => { if (text.trim() && staged.length && await run("commit", { message: text.trim() })) { setText(""); onCommit(); } };

  return (
    <section aria-label={say.title} className="dev-git flex min-h-0 flex-1 flex-col">
      <div className="dev-git-head head">
        {head}
        <DevHint about="git" words={words} />
        <button type="button" onClick={() => void read()} title={say.again} aria-label={say.again} className="icon"><RotateCw size={13} /></button>
      </div>
      {status ? <div className="dev-git-branch mx-2 mb-1 flex h-[28px] flex-none items-center pointer-coarse:h-11">
        {naming ? (
          <form onSubmit={(event) => { event.preventDefault(); const branch = String(new FormData(event.currentTarget).get("branch") ?? "").trim(); if (branch) void run("switch", { branch, create: true }).then((done) => { if (done) setNaming(false); }); }} className="dev-git-new flex min-w-0 flex-1 items-center">
            <input name="branch" autoFocus aria-label={say.newBranch} placeholder={say.newBranch} spellCheck={false} onKeyDown={(event) => { if (event.key === "Escape") setNaming(false); }} className="field code h-[24px] w-full py-0 text-[12px]" />
            <button type="submit" title={say.make} aria-label={say.make} className="icon"><Check size={13} /></button>
          </form>
        ) : (
          <>
            <GitBranch size={12} aria-hidden className="shrink-0 text-[var(--dim)]" />
            <select value={status.branch ?? ""} disabled={busy} onChange={(event) => void run("switch", { branch: event.target.value, create: false })} aria-label={say.branch} className="code min-w-0 flex-1 bg-transparent px-1 text-[12px] font-normal hover:text-white [&_option]:bg-[var(--t1)]">{status.branch === null ? <option value="">{words.top.noBranch}</option> : null}{status.branches.map((name) => <option key={name}>{name}</option>)}</select>
            {status.ahead || status.behind ? <span title={say.apart(status.ahead, status.behind)} className="text-[12px] font-normal whitespace-nowrap text-[var(--dim)]">{status.ahead ? `↑${status.ahead}` : ""}{status.behind ? `↓${status.behind}` : ""}</span> : null}
            <button type="button" onClick={() => setNaming(true)} title={say.newBranch} aria-label={say.newBranch} className="icon"><Plus size={13} /></button>
          </>
        )}
      </div> : null}
      {none ? <div className="dev-git-none grid justify-items-start gap-2 px-3"><p>{say.none}</p><button type="button" disabled={busy} onClick={() => void run("init", undefined).then((done) => { if (done) { setNone(false); void read(); } })} className="key">{say.init}</button></div> : (
        <>
          {files.length ? (
            <form onSubmit={(event) => { event.preventDefault(); void commit(); }} className="dev-git-commit flex flex-none items-stretch gap-1.5 px-3 pb-2">
              <textarea value={text} rows={1} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void commit(); } }} aria-label={say.message} placeholder={staged.length ? say.message : say.pickFirst} className="field max-h-24 flex-1 resize-none [field-sizing:content]" />
              <button type="submit" disabled={busy || !text.trim() || !staged.length} title={say.howCommit} className="key">{say.commit}{staged.length ? ` ${staged.length}` : ""}</button>
            </form>
          ) : null}
          {nameless ? <DevWho words={words} busy={busy} onCancel={() => setNameless(false)} onDone={(who) => void run("who", who).then((done) => { if (done) { setNameless(false); void commit(); } })} /> : null}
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
                          <DevIcon path={path} size={15} /><span className="truncate">{nameOf(path)}</span><span className="min-w-0 flex-1 truncate text-[11px] text-[var(--dim)]">{parentOf(path)}</span>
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
            <ul>{log?.commits.map(({ id, subject, author, at }) => <li key={id} title={`${id.slice(0, 8)} · ${author}`} className="flex items-baseline gap-2 px-3 py-0.5"><span className="code text-[11px] text-[var(--dim)]">{id.slice(0, 7)}</span><span className="min-w-0 flex-1 truncate">{subject}</span><span className="shrink-0 text-[11px] text-[var(--dim)]">{ago(at, lang)}</span></li>)}</ul>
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
