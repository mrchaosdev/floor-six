import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { FlaskConical, GitCommitHorizontal, Save, type LucideIcon } from "lucide-react";
import { ago, clock, useDesk, whyOf } from "@/dev/desk";
import { callOf, inkOf } from "@/dev/faces";
import type { LogLine } from "@/dev/store";
import { nameOf } from "@/dev/tree";
import type { GitLog } from "@/dev/wire";

/** The last lines are enough to look at; the rest is in the tabs of the runs and the changes. */
const SHOWN = 400;

/** Leaves out what says nothing new: a job that only spent more, a step that is over, a list without files, a summary somebody just said. */
export function news(log: LogLine[]) {
  const steps = new Set<string>();
  let state = "", said = "";
  return log.filter(({ body, agent }) => {
    if (body.kind === "agent" || body.kind === "checkpoint" || body.kind === "shot") return false;
    if (body.kind === "files") return body.files.length > 0;
    if (body.kind === "job") { const same = body.job.state === state; state = body.job.state; return !same; }
    // The command says itself how it went, and the plan and the verdict have a line of their own.
    if (body.kind === "step" && (body.step.tool === "run" || (body.step.tool === "say" && ["plan", "verdict"].includes(body.step.title)))) return false;
    if (body.kind === "step") { const id = `${agent} ${body.step.n}`; if (steps.has(id)) return false; steps.add(id); if (body.step.tool === "say") said = body.step.title; }
    if (body.kind === "summary") return !said || !body.text.startsWith(said);
    return true;
  });
}

/** One line of the log in words, or nothing when it has none. */
export function useTell() {
  const { book, words, openFile } = useDesk();
  const { log: say } = words;
  const part = (id: string) => book?.plan?.parts.find((one) => one.id === id)?.title ?? id;
  const file = (path: string) => <Name path={path} onOpen={openFile} />;
  return ({ body, agent }: LogLine): ReactNode => {
    switch (body.kind) {
      case "job": return body.job.state === "approval" ? null : words.you.states[body.job.state];
      case "plan": return `${say.plan}, ${words.plan.version(body.plan.version)}`;
      case "step": return <>{say.tools[body.step.tool] ?? body.step.tool} {body.step.tool !== "look" && /[\\/.]/.test(body.step.title) && !body.step.title.includes(" ") ? file(body.step.title) : body.step.title}</>;
      case "run": if (body.run.state === "running") return book?.runs.find(({ id }) => id === body.run.id)?.state === "running" ? <>{say.tools.run} <span className="code text-[12px]">{body.run.command}</span></> : null; return <><span className="code text-[12px]">{body.run.command}</span> <span className={body.run.state === "passed" ? "text-[var(--green)]" : "text-[var(--red)]"}>{words.output.states[body.run.state]}</span></>;
      case "files": return <>{say.files(body.files.length)}: {body.files.map(({ path }, n) => <span key={path}>{n ? ", " : ""}{file(path)}</span>)}</>;
      case "ask": return <>{say.asks} <span className="code text-[12px]">{body.ask.command}</span></>;
      case "answered": return (body.answer === "no" ? say.no : say.yes)(callOf(agent ?? "", book?.agents));
      case "review": return <span className={body.review.passed ? "text-[var(--green)]" : "text-[var(--red)]"}>{body.review.passed ? say.passed(part(body.review.part)) : say.back(part(body.review.part))}</span>;
      case "merge": return body.merge.state === "running" ? null : body.merge.state === "clean" ? say.merged(part(body.merge.part)) : <span className="text-[var(--red)]">{say.conflict(part(body.merge.part))}</span>;
      case "note": return body.note.reply ? `${say.answer}: ${body.note.reply.text}` : `${say.note}: ${body.note.note.text}`;
      case "trouble": return <span className="text-[var(--red)]">{whyOf(words, body)[0]}</span>;
      case "summary": return `${say.summary}: ${body.text}`;
      default: return null;
    }
  };
}
const Name = ({ path, onOpen }: { path: string; onOpen: (path: string) => void }) => <button type="button" title={path} onClick={() => onOpen(path)} className="code min-h-0! text-[12px] text-[var(--blue)] hover:underline">{nameOf(path)}</button>;

/** What happened, one line each. */
export function DevLog({ head }: { head: ReactNode }) {
  const { book, words, openFile } = useDesk();
  const { log: say } = words;
  const box = useRef<HTMLDivElement>(null);
  const down = useRef(true);
  const tell = useTell();
  // Where an agent stands is in the column of the team, so it is not said again here.
  const lines = useMemo(() => news(book?.log ?? []).slice(-SHOWN), [book?.log]);
  useEffect(() => { const host = box.current; if (host && down.current) host.scrollTop = host.scrollHeight; }, [lines]);
  return (
    <section aria-label={say.title} className="dev-log flex h-full min-h-0 flex-col">
      <div className="dev-log-head head">{head}</div>
      <div ref={box} tabIndex={0} role="log" aria-live="off" aria-label={say.title} onScroll={(event) => { const host = event.currentTarget; down.current = host.scrollTop + host.clientHeight > host.scrollHeight - 24; }} className="dev-log-lines min-h-0 flex-1 overflow-auto px-3 pb-2">
        {book ? null : <Before file={(path) => <Name path={path} onOpen={openFile} />} />}
        {lines.map((line) => {
          const text = tell(line);
          const agent = ["answered", "note"].includes(line.body.kind) ? null : book?.agents.find(({ id }) => id === line.agent);
          return text ? <p key={line.seq} className="flex gap-2 leading-[1.6]"><time className="code shrink-0 text-[11px] leading-[1.9] text-[var(--dim)]">{clock(line.at)}</time><span className="min-w-0 break-words">{agent ? <b className="font-semibold" style={{ color: inkOf(agent) }}>{agent.name} </b> : null}{text}</span></p> : null;
        })}
      </div>
    </section>
  );
}

/** Before there is a job: what the person did, and what became of the project until then. The newest comes first. */
function Before({ file }: { file: (path: string) => ReactNode }) {
  const { docs, link, project, store, tested, words, lang } = useDesk();
  const { log: say, output } = words;
  const saves = useSyncExternalStore(docs.subscribe, () => docs.saved().map(({ path, at }) => `${at} ${path}`).join("\n"));
  const [past, setPast] = useState<GitLog["commits"]>([]);
  useEffect(() => {
    let live = true, timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => void link.call<GitLog>("POST", `/projects/${project.id}/git/log`, { path: null, limit: 30 }).then(({ commits }) => { if (live) setPast(commits); }, () => {});
    read();
    const stop = store.hear(({ body }) => { if (body.kind === "project" && body.project.id === project.id) { clearTimeout(timer); timer = setTimeout(read, 250); } });
    return () => { live = false; clearTimeout(timer); stop(); };
  }, [link, project.id, store]);
  const rows: { at: number; key: string; Sign: LucideIcon; text: ReactNode }[] = [
    ...past.map(({ id, at, subject, author }) => ({ at, key: id, Sign: GitCommitHorizontal, text: <><span className="text-white">{subject}</span> <span className="text-[var(--dim)]">{author}</span></> })),
    ...saves.split("\n").filter(Boolean).map((one) => { const [at, ...path] = one.split(" "); return { at: Number(at), key: one, Sign: Save, text: <>{say.wrote} {file(path.join(" "))}</> }; }),
  ];
  if (tested) {
    const bad = tested.tests.filter(({ passed }) => !passed).length, good = tested.tests.length - bad;
    rows.push({ at: tested.at, key: "tests", Sign: FlaskConical, text: <><span className="code text-[12px]">{project.test}</span> {good ? <span className="text-[var(--green)]">{output.passed(good)}</span> : null}{good && bad ? ", " : ""}{bad ? <span className="text-[var(--red)]">{output.failed(bad)}</span> : null}</> });
  }
  if (!rows.length) return <p className="text-[var(--dim)]">{say.none}</p>;
  return <ul>{rows.sort((a, b) => b.at - a.at).map(({ at, key, Sign, text }) => <li key={key} className="flex items-start gap-2 py-[3px]"><Sign size={13} aria-hidden className="mt-0.5 shrink-0 text-[var(--dim)]" /><span className="min-w-0 flex-1 break-words">{text}</span><time dateTime={new Date(at).toISOString()} className="shrink-0 text-[12px] text-[var(--dim)]">{ago(at, lang)}</time></li>)}</ul>;
}
