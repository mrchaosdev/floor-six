import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Play } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import { workspace } from "@/content/workspace";
import { type Server, liveCrew } from "@/team/live";
import { person } from "@/team/staff";
import { StuckBox } from "./StuckBox";

/** Where you say what you need, and the one thing to press next. */
export function Ask({ director, view, server, held, onSee, seen }: { director: Director; view: View; server: Server | null | undefined; held: boolean; onSee: () => void; seen: boolean }) {
  const [typed, setTyped] = useState("");
  const touched = useRef(false);
  const { look, phase } = view;
  const { ui } = look;
  const words = workspace(look);
  const free = phase === "idle" || phase === "done";
  const last = view.chat.length > 1 ? view.chat[view.chat.length - 1] : null;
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

  const switchTo = (live: boolean) => { touched.current = true; if (live !== view.live) director.setCrew(live ? liveCrew : director.script); };
  return (
    <section aria-label={words.need} onPointerDown={touch} onKeyDown={touch} className="flex min-h-0 min-w-0 flex-col">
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
        {phase === "done" ? <button type="button" onClick={onSee} className={cn("f6-key mt-3 flex min-h-12 w-full items-center justify-center gap-2 text-xl", seen && "lg:hidden")}>{words.see}<ArrowDown aria-hidden size={20} strokeWidth={3} /></button> : null}
        {/* On a phone the talk is further down, so what the lead said last shows here too. The log there reads it out. */}
        {last?.from === "lead" && !view.stuck.length ? <p aria-hidden className="mt-2 line-clamp-3 text-[15px] leading-tight lg:hidden"><b className="font-semibold">{person("lead").name}:</b> {last.text}</p> : null}
      </div>
      {view.stuck.length ? <div className="f6-term flex min-h-0 flex-col p-2"><StuckBox director={director} view={view} /></div> : null}
    </section>
  );
}
