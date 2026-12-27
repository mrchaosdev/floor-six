import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, Play } from "lucide-react";
import { cn } from "@/lib/cn";
import { isStuck, type Director, type Plan, type View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { workspace } from "@/content/workspace";
import { type Server, liveCrew } from "@/team/live";
import { person } from "@/team/staff";
import { Name } from "./Name";
import { Scroll } from "./Scroll";
import { StuckBox } from "./StuckBox";

/** Where you say what you need, the one thing to press next, and below them the talk with the lead. */
export function Ask({ director, view, server, held, onSee }: { director: Director; view: View; server: Server | null | undefined; held: boolean; onSee: (() => void) | null }) {
  const [typed, setTyped] = useState("");
  const touched = useRef(false);
  const { look, phase } = view;
  const { ui } = look;
  const words = workspace(look);
  const free = phase === "idle" || phase === "done";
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
    <ul className="mt-2 grid gap-1.5">
      {plan.job.tasks.map((task) => {
        const now = plan.status[task.id];
        const stuck = plan === view.plan && isStuck(view, task.id);
        return (
          <li key={task.id} className="border-l-[3px] pl-2" style={{ borderColor: person(plan.owner[task.id]).ink }}>
            <span className="flex justify-between gap-2"><Name id={plan.owner[task.id]} /><span className={cn("flex items-center gap-1", stuck && "text-[#ffdc5e]")}>{now === "done" ? <Check aria-hidden size={14} /> : null}{stuck ? lesson(look.lang).stuck.label : ui.status[now]}</span></span>
            <span className="block text-white">{task.title}</span>
          </li>
        );
      })}
    </ul>
  );

  const switchTo = (live: boolean) => { touched.current = true; if (live !== view.live) director.setCrew(live ? liveCrew : director.script); };
  return (
    <section aria-label={words.need} onPointerDown={touch} onKeyDown={touch} className="flex min-h-0 min-w-0 flex-col border-[var(--ink)] [grid-area:ask] lg:border-r-[3px]">
      <div className="shrink-0 bg-[var(--soft)] px-3 pt-2 pb-3 text-[#26283a]">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3">
          <label htmlFor="f6-ask" className="text-xl font-semibold">{free ? words.need : words.change}</label>
          {server?.live ? (
            <span role="group" aria-label={ui.connect} className="flex border-2 border-[var(--ink)] text-[15px]">
              {[true, false].map((live) => <button key={String(live)} type="button" aria-pressed={view.live === live} onClick={() => switchTo(live)} className="min-h-11 px-2.5 aria-pressed:bg-[var(--ink)] aria-pressed:text-white lg:min-h-0">{live ? ui.live : ui.script}</button>)}
            </span>
          ) : <a href="#api" className="inline-flex min-h-11 items-center text-[15px] underline decoration-2 underline-offset-4 hover:no-underline lg:min-h-0">{ui.connect}</a>}
        </div>
        <form onSubmit={(event: FormEvent) => { event.preventDefault(); send(typed); }} className="mt-1.5 flex items-stretch border-[3px] border-[var(--ink)] bg-white focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[var(--ink)]">
          <input id="f6-ask" value={typed} onFocus={touch} onChange={(event) => { touched.current = true; setTyped(event.target.value); }} autoComplete="off" maxLength={600} placeholder={free ? words.hint : ui.busyPlaceholder} className="h-11 min-w-0 flex-1 bg-transparent px-3 text-[16px] outline-none placeholder:text-[#5a5e74] focus-visible:!outline-none" />
          <button type="submit" aria-label="Send" className={cn("grid w-12 shrink-0 place-items-center border-l-[3px] border-[var(--ink)]", free && phase !== "done" ? "bg-[var(--hot)] text-[var(--on-hot)] hover:bg-[var(--hot2)]" : "hover:bg-[var(--cool)]")}><ArrowUp size={22} strokeWidth={3} /></button>
        </form>
        <div role="group" aria-label={ui.try} className={cn("mt-2 grid gap-1", !free && "max-lg:hidden")}>
          {look.jobs.map((item) => <button key={item.ask} type="button" disabled={!free} onClick={() => send(item.ask)} className="min-h-11 border-2 border-[var(--ink)] bg-white px-2.5 py-0.5 text-left text-[15px] leading-tight enabled:hover:bg-[var(--cool)] disabled:border-dashed disabled:bg-transparent disabled:opacity-60 lg:min-h-8">{item.ask}</button>)}
        </div>
        {phase === "asking" ? (
          <div className="mt-3">
            <button type="button" onClick={() => director.approve()} className="f6-key flex min-h-12 w-full items-center justify-center gap-2 text-xl"><Play aria-hidden size={20} strokeWidth={3} />{ui.run}</button>
            <p className="mt-2 text-[15px] leading-tight">{words.orChange}</p>
          </div>
        ) : null}
        {/* On a wide screen the result is already in front of you, unless you went to look at something else. */}
        {phase === "done" ? <button type="button" onClick={onSee ?? (() => document.getElementById("papers")?.scrollIntoView({ behavior: director.still ? "auto" : "smooth" }))} className={cn("f6-key mt-3 flex min-h-12 w-full items-center justify-center gap-2 text-xl", !onSee && "lg:hidden")}>{words.see}<ArrowDown aria-hidden size={20} strokeWidth={3} /></button> : null}
      </div>
      {/* Short on a phone, so the room is not pushed far down. The board you are asked to approve gets more, and a stuck box all it needs. */}
      <div className={cn("f6-term flex min-h-0 flex-col border-t-[3px] border-[var(--ink)] !text-[15px] lg:h-auto lg:flex-1", view.stuck.length ? "h-auto" : phase === "asking" ? "h-64" : "h-36")}>
        {view.stuck.length ? <div className="shrink-0 overflow-y-auto p-2 lg:max-h-[75%]"><StuckBox director={director} view={view} /></div> : null}
        <Scroll mark={`${view.chat.length}${view.phase}${view.stuck.length}`} label={`${ui.chat} ${person("lead").name}`} className={cn("flex flex-col gap-3 px-3 py-2.5", view.stuck.length && "max-lg:h-28 max-lg:flex-none")}>
          {view.chat.map((item, i) => item.from === "you" ? (
            <p key={item.id} className="ml-8 shrink-0 self-end border-2 border-[var(--t3)] px-2.5 py-1 text-white">{item.text}</p>
          ) : (
            <div key={item.id} className="shrink-0">{view.chat[i - 1]?.from === "lead" ? null : <Name id="lead" />}<p>{item.text}</p>{item.plan ? board(item.plan) : null}</div>
          ))}
        </Scroll>
      </div>
    </section>
  );
}
