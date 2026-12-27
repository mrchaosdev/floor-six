import { Check, CirclePause, Hand, Hourglass, LoaderCircle, Lightbulb, Pause, Play, Square, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { money, useDesk } from "@/dev/desk";
import { faceOf, inkOf } from "@/dev/faces";
import { isOver } from "@/dev/store";
import type { Agent, AgentState, ControlAction } from "@/dev/wire";
import { Portrait } from "../Portrait";

/** Each state has a shape of its own, so it can be told without the colours. */
const SIGNS: Record<AgentState, [LucideIcon, string]> = {
  waiting: [Hourglass, "text-[var(--dim)]"], thinking: [Lightbulb, "text-[var(--blue)]"], working: [LoaderCircle, "text-[var(--green)] [&_svg]:animate-[dev-turn_1.6s_linear_infinite] motion-reduce:[&_svg]:animate-none"],
  asking: [Hand, "bg-[var(--sun)] px-1 text-[#14182f]"], paused: [CirclePause, "text-[var(--dim)]"], done: [Check, "text-[var(--green)]"], stopped: [Square, "text-[var(--dim)]"], failed: [TriangleAlert, "bg-[var(--red)] px-1 text-[#14182f]"],
};

/** Everybody on the job: what they do, who they wait for, what they cost. */
export function DevAgents() {
  const { book, words, lang, link, tell, ask, showDiff } = useDesk();
  const { agents: say } = words;
  const over = !book || isOver(book) || book.job.state === "ready";
  const control = (action: ControlAction, agent: string | null) => link.call("POST", `/jobs/${book!.job.id}/control`, { action, agent }).catch(tell);
  const stop = async (agent: Agent | null) => {
    const yes = await ask({ title: agent ? say.stopAsk(agent.name) : say.stopAllAsk, text: agent ? say.stopText : say.stopAllText, answers: [{ id: "no", label: words.middle.cancel }, { id: "yes", label: say.stopAll, look: "danger" }] });
    if (yes === "yes") void control("stop", agent?.id ?? null);
  };
  const called = (id: string) => (id === "you" ? say.you : book?.agents.find((one) => one.id === id)?.name ?? id);
  // Who needs you comes first; the others keep their places.
  const agents = [...(book?.agents ?? [])].sort((a, b) => Number(["asking", "failed"].includes(b.state)) - Number(["asking", "failed"].includes(a.state)));
  const paused = book?.job.state === "paused";

  return (
    <section aria-label={say.title} className="dev-agents flex max-h-full min-h-0 flex-col">
      <div className="dev-agents-head head">
        <h2 className="mr-auto">{say.title}</h2>
        {over || book.job.state === "approval" ? null : <button type="button" onClick={() => void control(paused ? "resume" : "pause", null)} className="icon" title={paused ? say.resumeAll : say.pauseAll} aria-label={paused ? say.resumeAll : say.pauseAll}>{paused ? <Play size={13} /> : <Pause size={13} />}</button>}
        {over ? null : <button type="button" onClick={() => void stop(null)} className="icon hover:text-[var(--red)]" title={say.stopAllAsk} aria-label={say.stopAllAsk}><Square size={12} fill="currentColor" /></button>}
      </div>
      {agents.length ? null : <p className="px-3 pb-3 text-[var(--dim)]">{say.none}</p>}
      <ul className="min-h-0 overflow-auto pb-1">
        {agents.map((agent) => {
          const [Sign, look] = SIGNS[agent.state];
          const files = book?.files[agent.id]?.files ?? [];
          const names = agent.state === "waiting" ? agent.waitsFor.map(called) : [];
          const full = names.length ? say.waits(names) : say.states[agent.state];
          // A long list would push out who it is about.
          const waits = names.length > 2 ? `${say.waits(names.slice(0, 1))} +${names.length - 1}` : full;
          const ended = ["done", "stopped", "failed"].includes(agent.state);
          return (
            <li key={agent.id} className="group flex items-center gap-2 py-1 pr-1.5 pl-3 hover:bg-[var(--t5)]">
              <Portrait id={faceOf(agent)} size={1.75} off={agent.state === "stopped"} />
              <div className="dev-agents-one min-w-0 flex-1 leading-[1.35]">
                <p className="flex items-center gap-1.5">
                  <b title={`${say.roles[agent.role]}, ${agent.model}`} className="shrink-0 font-semibold" style={{ color: inkOf(agent) }}>{agent.name}</b>
                  <span title={full} className={cn("ml-auto flex min-w-0 items-center gap-1 text-[12px] font-medium", look)}><Sign size={12} aria-hidden className="shrink-0" /><span className="truncate">{waits}</span></span>
                </p>
                <p className="flex items-center gap-1.5 text-[12px] text-[var(--dim)]">
                  <span className="truncate" title={agent.doing}>{agent.doing || say.roles[agent.role]}</span>
                  {files.length ? <button type="button" onClick={() => showDiff(agent.id)} title={say.changes(agent.name)} aria-label={say.changes(agent.name)} className="code ml-auto min-h-0! shrink-0 text-[11px] hover:underline"><span className="text-[var(--green)]">+{files.reduce((sum, file) => sum + file.added, 0)}</span> <span className="text-[var(--red)]">−{files.reduce((sum, file) => sum + file.removed, 0)}</span></button> : null}
                  <span className={cn("shrink-0 tabular-nums", !files.length && "ml-auto")}>{money(agent.spend.usd, lang)}</span>
                </p>
              </div>
              {over || ended || agent.role === "lead" ? <span aria-hidden className="w-6 shrink-0" /> : <button type="button" onClick={() => void stop(agent)} title={say.stop(agent.name)} aria-label={say.stop(agent.name)} className="icon hover:text-[var(--red)]"><Square size={11} fill="currentColor" /></button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
