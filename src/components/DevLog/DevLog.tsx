import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { clock, useDesk } from "@/dev/desk";
import { callOf, inkOf } from "@/dev/faces";
import type { LogLine } from "@/dev/store";
import { nameOf } from "@/dev/tree";

/** The last lines are enough to look at; the rest is in the tabs of the runs and the changes. */
const SHOWN = 400;

/** What happened, one line each. */
export function DevLog({ head }: { head: ReactNode }) {
  const { book, words, openFile } = useDesk();
  const { log: say } = words;
  const box = useRef<HTMLDivElement>(null);
  const down = useRef(true);
  const part = (id: string) => book?.plan?.parts.find((one) => one.id === id)?.title ?? id;
  const file = (path: string) => <button type="button" title={path} onClick={() => openFile(path)} className="code min-h-0! text-[12px] text-[var(--blue)] hover:underline">{nameOf(path)}</button>;
  const tell = ({ body, agent }: LogLine): ReactNode => {
    switch (body.kind) {
      case "job": return body.job.state === "approval" ? null : words.you.states[body.job.state];
      case "plan": return `${say.plan}, ${words.plan.version(body.plan.version)}`;
      case "step": return <>{say.tools[body.step.tool] ?? body.step.tool} {/[\\/.]/.test(body.step.title) && !body.step.title.includes(" ") ? file(body.step.title) : body.step.title}</>;
      case "run": return body.run.state === "running" ? null : <><span className="code text-[12px]">{body.run.command}</span> <span className={body.run.state === "passed" ? "text-[var(--green)]" : "text-[var(--red)]"}>{words.output.states[body.run.state]}</span></>;
      case "files": return <>{say.files(body.files.length)}: {body.files.map(({ path }, n) => <span key={path}>{n ? ", " : ""}{file(path)}</span>)}</>;
      case "ask": return <>{say.asks} <span className="code text-[12px]">{body.ask.command}</span></>;
      case "answered": return (body.answer === "no" ? say.no : say.yes)(callOf(agent ?? "", book?.agents));
      case "review": return <span className={body.review.passed ? "text-[var(--green)]" : "text-[var(--red)]"}>{body.review.passed ? say.passed(part(body.review.part)) : say.back(part(body.review.part))}</span>;
      case "merge": return body.merge.state === "running" ? null : body.merge.state === "clean" ? say.merged(part(body.merge.part)) : <span className="text-[var(--red)]">{say.conflict(part(body.merge.part))}</span>;
      case "note": return body.note.reply ? `${say.answer}: ${body.note.reply.text}` : `${say.note}: ${body.note.note.text}`;
      case "trouble": return <span className="text-[var(--red)]">{words.errors[body.code][0]}</span>;
      case "summary": return `${say.summary}: ${body.text}`;
      default: return null;
    }
  };
  // Where an agent stands is in the column of the team, so it is not said again here.
  const lines = useMemo(() => (book?.log ?? []).filter(({ body }) => !["agent", "checkpoint"].includes(body.kind)).slice(-SHOWN), [book?.log]);
  useEffect(() => { const host = box.current; if (host && down.current) host.scrollTop = host.scrollHeight; }, [lines]);
  return (
    <section aria-label={say.title} className="dev-log flex h-full min-h-0 flex-col">
      <div className="dev-log-head head">{head}</div>
      <div ref={box} tabIndex={0} role="log" aria-live="off" aria-label={say.title} onScroll={(event) => { const host = event.currentTarget; down.current = host.scrollTop + host.clientHeight > host.scrollHeight - 24; }} className="dev-log-lines min-h-0 flex-1 overflow-auto px-3 pb-2">
        {lines.length ? null : <p className="text-[var(--dim)]">{say.none}</p>}
        {lines.map((line) => {
          const text = tell(line);
          const agent = ["answered", "note"].includes(line.body.kind) ? null : book?.agents.find(({ id }) => id === line.agent);
          return text ? <p key={line.seq} className="flex gap-2 leading-[1.6]"><time className="code shrink-0 text-[11px] leading-[1.9] text-[var(--dim)]">{clock(line.at)}</time><span className="min-w-0 break-words">{agent ? <b className="font-semibold" style={{ color: inkOf(agent) }}>{agent.name} </b> : null}{text}</span></p> : null;
        })}
      </div>
    </section>
  );
}
