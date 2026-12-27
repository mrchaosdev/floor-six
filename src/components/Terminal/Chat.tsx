import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Download } from "lucide-react";
import { cn } from "@/lib/cn";
import { isStuck, type Director, type Plan, type View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { type Server, liveCrew } from "@/team/live";
import { person } from "@/team/staff";
import { MARK } from "./mark";
import { save } from "./result";
import { planOf } from "@/team/share";
import { SharePlan } from "../SharePlan";
import { Name } from "./Name";
import { Scroll } from "./Scroll";
import { StuckBox } from "./StuckBox";

/** The talk with the lead, the only one you speak to. */
export function Chat({ director, view, server, spin, held }: { director: Director; view: View; server: Server | null | undefined; spin: string; held: boolean }) {
  const [typed, setTyped] = useState("");
  const touched = useRef(false);
  const { look } = view;
  const { ui } = look;
  const known = useRef(server);
  known.current = server;
  const waiting = useRef(held);
  waiting.current = held;

  const send = (text: string) => {
    if (!text.trim()) return;
    touched.current = true;
    setTyped("");
    void director.listen(text.trim());
  };

  // Left alone, the scripted demo types its first job itself. Live agents cost money, so they wait for you. It also makes way for a plan from a link.
  useEffect(() => {
    const { ask } = look.jobs[0];
    let n = 0;
    let timer = setTimeout(function type() {
      if (touched.current || director.view.live || director.view.phase !== "idle") { if (!touched.current) setTyped(""); return; }
      if (document.hidden || known.current === undefined || waiting.current) { timer = setTimeout(type, 400); return; }
      n = director.still ? ask.length : n + 1;
      setTyped(ask.slice(0, n));
      if (n < ask.length) timer = setTimeout(type, 45);
      else timer = setTimeout(() => { if (touched.current) return; setTyped(""); if (director.view.live || director.view.phase !== "idle" || waiting.current) return; director.auto = true; void director.listen(ask); }, 500);
    }, 1400);
    return () => { clearTimeout(timer); setTyped(""); };
  }, [director, look]);
  const touch = () => { director.auto = false; if (!touched.current) { touched.current = true; if (view.phase === "idle") setTyped(""); } };

  const board = (plan: Plan) => (
    <ul className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-1">
      {plan.job.tasks.map((task) => {
        const now = plan.status[task.id];
        return (
          <li key={task.id} className="flex gap-2 whitespace-nowrap">
            <span aria-hidden className="shrink-0 whitespace-pre" style={now === "doing" || now === "fixing" ? { color: person(plan.owner[task.id]).ink } : undefined}>{MARK[now] || `[${spin}]`}</span>
            <span className="w-[var(--who)] shrink-0"><Name id={plan.owner[task.id]} /></span>
            <span className="min-w-0 truncate text-white">{task.title}</span>
            <span className="ml-auto shrink-0 pl-1">{plan === view.plan && isStuck(view, task.id) ? <span className="text-[#ffdc5e]">{lesson(look.lang).stuck.label}</span> : ui.status[now]}</span>
          </li>
        );
      })}
    </ul>
  );

  const switchTo = (live: boolean) => { touched.current = true; if (live !== view.live) director.setCrew(live ? liveCrew : director.script); };
  const own = view.phase === "done" && view.plan ? planOf(view.plan.job) : null;
  const button = "bg-[var(--hot)] px-4 py-1.5 font-semibold text-[var(--on-hot)] hover:bg-[var(--hot2)]";
  return (
    <section aria-label={`${ui.chat} ${person("lead").name}`} onPointerDown={touch} onKeyDown={touch} className="flex h-[34rem] min-h-0 min-w-0 flex-col border-[var(--t2)] xl:h-auto xl:border-r-2">
      <div className="flex h-11 shrink-0 items-center justify-between border-b-2 border-[var(--t2)] pl-5 whitespace-nowrap">
        <span>{ui.chat} <Name id="lead" /></span>
        {server?.live ? (
          <span role="group" aria-label={ui.connect} className="flex h-full">
            {[true, false].map((live) => <button key={String(live)} type="button" aria-pressed={view.live === live} onClick={() => switchTo(live)} className="border-l-2 border-[var(--t2)] px-3 hover:text-white aria-pressed:bg-[var(--cool)] aria-pressed:font-semibold aria-pressed:text-[#1c1e2c]">{live ? ui.live : ui.script}</button>)}
          </span>
        ) : <a href="#api" className="pr-4 underline decoration-2 underline-offset-4 hover:text-white">{ui.connect}</a>}
      </div>
      <Scroll mark={`${view.chat.length}${view.phase}${view.stuck.length}`} label={ui.chat} className="flex flex-col gap-3.5 px-5 py-4">
        {view.chat.map((item, i) => item.from === "you" ? (
          <p key={item.id} className="ml-10 self-end bg-[var(--hot)] px-3.5 py-2 font-medium text-[var(--on-hot)]">{item.text}</p>
        ) : (
          <div key={item.id} className={item.plan ? "w-full" : "mr-6"}>{view.chat[i - 1]?.from === "lead" ? null : <Name id="lead" />}<p className="text-white">{item.text}</p>{item.plan ? board(item.plan) : null}</div>
        ))}
        {view.stuck.length ? <StuckBox director={director} view={view} /> : view.phase === "planning" ? <p aria-hidden>{spin}</p> : null}
        {view.phase === "asking" ? <button type="button" onClick={() => director.approve()} className={cn(button, "self-start")}>{ui.run}</button> : null}
        {view.phase === "done" && view.plan ? <button type="button" onClick={() => save(director, view.plan!)} className={cn(button, "flex items-center gap-2 self-start")}><Download size={17} />{ui.download}</button> : null}
        {own ? <div className="self-start"><SharePlan view={view} plan={own} className="border-2 border-[var(--t4)] text-white hover:bg-white hover:text-[#1c1e2c]" /></div> : null}
        {view.phase === "idle" || view.phase === "done" ? <div role="group" aria-label={ui.try} className="grid justify-items-start gap-2">{look.jobs.filter((item) => item.ask !== view.plan?.job.ask).map((item) => <button key={item.ask} type="button" onClick={() => send(item.ask)} className="border-2 border-[var(--t3)] px-3 py-1 text-left hover:border-white hover:text-white">{item.ask}</button>)}</div> : null}
      </Scroll>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); send(typed); }} className="m-3 flex items-center border-2 border-[var(--t3)] pl-3.5 focus-within:border-[var(--hot2)]">
        <label htmlFor="f6-ask" className="sr-only">{ui.placeholder}</label>
        <input id="f6-ask" value={typed} onFocus={touch} onChange={(event) => { touched.current = true; setTyped(event.target.value); }} autoComplete="off" maxLength={600} placeholder={view.phase === "idle" || view.phase === "done" ? ui.placeholder : ui.busyPlaceholder} className="h-12 min-w-0 flex-1 bg-transparent text-white caret-[var(--hot2)] outline-none placeholder:text-[var(--t4)] placeholder:opacity-75" />
        <button type="submit" aria-label="Send" className="grid size-12 shrink-0 place-items-center text-white hover:bg-[var(--hot)] hover:text-[var(--on-hot)]"><ArrowUp size={20} /></button>
      </form>
    </section>
  );
}
