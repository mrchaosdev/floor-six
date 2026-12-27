import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject, type CSSProperties } from "react";
import { ArrowUp, Download, FastForward, Gift, Maximize2, Volume2, VolumeX, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { FINAL, isStuck, type Director, type Line, type Plan, type Status, type View } from "./director";
import { Bill, Session, Total } from "./Bill";
import { Flow, partOf } from "./Flow";
import { modelId } from "./cost";
import { lesson } from "./lesson";
import { ModelPick } from "./ModelPick";
import type { Server } from "./live";
import { liveCrew } from "./live";
import { Office } from "./Office";
import { toMarkdown } from "./outputs";
import { Sheet } from "./Sheet";
import { STAFF, person, type Role } from "./staff";

const SPIN = ["|", "/", "-", "\\"];
const MARK: Record<Status, string> = { todo: "[ ]", waiting: "[.]", doing: "", checking: "[?]", fixing: "[!]", done: "[x]" };

const Name = ({ id }: { id: Role }) => <b className="font-semibold whitespace-nowrap" style={{ color: person(id).ink }}>{person(id).name}</b>;
/** T1, T2 and so on, in the order the lead wrote them down. */
const code = (plan: Plan, id: string) => `T${plan.job.tasks.findIndex((task) => task.id === id) + 1}`;
const finished = (director: Director, plan: Plan) => plan.job.tasks.flatMap(({ id, file }) => { const output = director.papers[id]?.output; return output ? [{ file, output }] : []; });

function save(director: Director, plan: Plan) {
  const final = director.papers[FINAL]?.output;
  if (!final) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([toMarkdown(final, finished(director, plan))], { type: "text/markdown" }));
  link.download = "result.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Keeps to the newest line, unless someone has scrolled up to read. */
function Scroll({ mark, label, className, children }: { mark: unknown; label: string; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const stay = useRef(true);
  useEffect(() => { if (stay.current) box.current?.scrollTo({ top: box.current.scrollHeight }); }, [mark]);
  return (
    <div ref={box} role="log" aria-label={label} tabIndex={0} className={cn("f6-log min-h-0 flex-1 overflow-y-auto", className)}
      onScroll={({ currentTarget: it }) => { stay.current = it.scrollHeight - it.scrollTop - it.clientHeight < 40; }}>{children}</div>
  );
}

/** Whatever keeps failing, when it tries again by itself, and a button for the impatient. */
function StuckBox({ director, view }: { director: Director; view: View }) {
  const words = lesson(view.look.lang).stuck;
  const { stuck, plan } = view;
  const count = (next: number) => { const left = Math.max(0, Math.ceil((next - Date.now()) / 1000)); return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
  return (
    <div role="group" aria-label={words.title} className="border-2 border-dashed border-[#ffdc5e] px-3.5 py-3">
      <p className="font-semibold text-[#ffdc5e]">{words.title}</p>
      <ul className="mt-1.5 grid gap-2">
        {stuck.map(({ id, who, part, reason, next }) => {
          const task = plan?.job.tasks.find((item) => item.id === part);
          return (
            <li key={id} className="[overflow-wrap:anywhere]">
              <Name id={who} />{task ? ` ${task.file}` : ""}: <span className="text-white">{reason}</span>
              {/* The clock ticks every second: not something to read out. */}
              <span className="block text-[15px]" aria-hidden={Boolean(next)}>{next === null ? words.yours : next === 0 ? words.trying : words.next(count(next))}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[15px]">{words.pick}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" disabled={stuck.every(({ next }) => next === 0)} onClick={() => director.retry()} className="bg-[var(--hot)] px-4 py-1.5 font-semibold text-[var(--on-hot)] enabled:hover:bg-[var(--hot2)] disabled:opacity-60">{words.retry}</button>
        <a href="#api" className="underline decoration-2 underline-offset-4 hover:text-white">{view.look.ui.connect}</a>
        <button type="button" onClick={() => void director.listen(view.look.lang === "vi" ? "Dừng" : "Stop")} className="underline decoration-2 underline-offset-4 hover:text-white">{words.stop}</button>
      </div>
    </div>
  );
}

/** The talk with the lead, the only one you speak to. */
function Chat({ director, view, server, spin }: { director: Director; view: View; server: Server | null | undefined; spin: string }) {
  const [typed, setTyped] = useState("");
  const touched = useRef(false);
  const { look } = view;
  const { ui } = look;
  const known = useRef(server);
  known.current = server;

  const send = (text: string) => {
    if (!text.trim()) return;
    touched.current = true;
    setTyped("");
    void director.listen(text.trim());
  };

  // Left alone, the scripted demo types its first job itself. Live agents cost money, so they wait for you.
  useEffect(() => {
    const { ask } = look.jobs[0];
    let n = 0;
    let timer = setTimeout(function type() {
      if (touched.current || director.view.live) { if (!touched.current) setTyped(""); return; }
      if (document.hidden || known.current === undefined) { timer = setTimeout(type, 400); return; }
      n = director.still ? ask.length : n + 1;
      setTyped(ask.slice(0, n));
      if (n < ask.length) timer = setTimeout(type, 45);
      else timer = setTimeout(() => { if (touched.current) return; setTyped(""); if (director.view.live) return; director.auto = true; void director.listen(ask); }, 500);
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

function Entry({ line, sentBack }: { line: Line; sentBack: string }) {
  const { kind, who, to, text } = line;
  const [command, ...rest] = text.split(" ");
  return (
    <p className="grid grid-cols-[var(--who)_minmax(0,1fr)] gap-x-2">
      <Name id={who} />
      {kind === "run" ? <span>$ <span className="text-white">{command}</span> {rest.join(" ")}</span>
        : kind === "pass" ? <span>-&gt; <Name id={to!} /> {text}</span>
          : kind === "ok" ? <span className="text-[#7be3a2]">ok: {text}</span>
            : kind === "bad" ? <span className="text-[#ff8d85]">{sentBack} {text}</span>
              : <span className="text-[#ffdc5e]">{text}</span>}
    </p>
  );
}

/** Every command, from everyone, in the order it happened. */
function Shell({ director, view, followed, onWatch, spin }: { director: Director; view: View; followed: Role | null; onWatch: (id: Role | null) => void; spin: string }) {
  const { ui } = view.look;
  const lines = view.lines.filter((line) => !followed || line.who === followed || line.to === followed);
  const working = director.actors.filter((actor) => actor.busy && (!followed || actor.id === followed));
  return (
    <section aria-label="Terminal" className="flex h-[20rem] min-h-0 min-w-0 flex-none flex-col md:flex-1 border-t-2 border-[var(--t2)] bg-[var(--t1)] md:h-auto md:border-t-0 md:border-l-2">
      <div role="group" aria-label="Whose commands" className="flex shrink-0 overflow-x-auto border-b-2 border-[var(--t2)] [scrollbar-width:none]">
        {[null, ...STAFF.map(({ id }) => id)].map((id) => {
          const gone = id !== null && view.away.includes(id);
          return <button key={id ?? "all"} type="button" disabled={gone} aria-pressed={followed === id} onClick={() => onWatch(id)} className="shrink-0 px-[.55rem] py-2 font-medium whitespace-nowrap enabled:hover:bg-[var(--t5)] disabled:line-through disabled:opacity-60 aria-pressed:bg-[var(--t5)]" style={id ? { color: person(id).ink } : { color: "#fff" }}>{id ? person(id).name : ui.all}</button>;
        })}
      </div>
      <Scroll key={followed ?? "all"} mark={view.lines.length} label="Terminal" className="px-3.5 py-2.5 text-[15px]">
        {lines.length ? lines.map((line) => <Entry key={line.id} line={line} sentBack={ui.status.fixing} />) : <p>{ui.idle}</p>}
      </Scroll>
      {working.length ? (
        <ul className="shrink-0 border-t-2 border-[var(--t2)] px-3.5 py-2 text-[15px]">
          {working.map((actor) => (
            <li key={actor.id} className="flex items-center gap-2 whitespace-nowrap">
              <span aria-hidden className="whitespace-pre" style={{ color: person(actor.id).ink }}>{spin}</span><span className="w-[var(--who)] shrink-0"><Name id={actor.id} /></span>
              <span className="min-w-0 truncate">{actor.busy}</span>
              <span className="ml-auto block h-2 w-16 shrink-0 bg-[var(--t2)]"><i className="block h-full origin-left" style={{ background: person(actor.id).ink, transform: `scaleX(${actor.done})` }} /></span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** Who does what, with which model, and when it counts as done. Waits for your yes. */
function Board({ director, view, plan, spin }: { director: Director; view: View; plan: Plan; spin: string }) {
  const { ui } = view.look;
  const checked = !view.away.includes("review");
  const mark = (status: Status) => <span aria-hidden className="whitespace-pre">{MARK[status] || `[${spin}]`}</span>;
  const fixed = (label: string, who: Role, goal: string, status: Status, waits: string) => (
    <tr key={label} className="border-t border-[var(--t2)]">
      <td>{mark(status)}</td><td className="text-white">{label}</td><td><Name id={who} /></td><td className="whitespace-nowrap">{modelId(director.model(who))}</td><td>{waits}</td><td>{goal}</td>
    </tr>
  );
  const all = Object.values(plan.status);
  const started = all.some((status) => status !== "todo" && status !== "waiting");
  const parts = plan.job.tasks.map((task) => plan.status[task.id]);
  const partsDone = parts.every((status) => status === "done");
  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[46rem] text-[15px] [&_td]:py-[.42rem] [&_td]:pr-4 [&_td:first-child]:pl-4 [&_th]:py-2 [&_th]:pr-4 [&_th]:text-left [&_th]:font-medium">
        <thead><tr>{ui.head.map((label, i) => <th key={i} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          {plan.job.tasks.map((task) => {
            const status = plan.status[task.id];
            const free = status === "todo" || status === "waiting" || director.held(task.id);
            return (
              <tr key={task.id} className="border-t border-[var(--t2)]">
                <td className="whitespace-nowrap">{isStuck(view, task.id) ? <span className="text-[#ffdc5e]">{lesson(view.look.lang).stuck.label}</span> : mark(status)} {code(plan, task.id)}</td>
                <td className="text-white">{task.title}{task.sources?.length ? <span className="text-[var(--t4)]"> (api: {task.sources.join(", ")})</span> : null}</td>
                <td><Name id={plan.owner[task.id]} /></td>
                <td>
                  <ModelPick view={view} label={`${ui.model}: ${task.title}`} value={{ tier: plan.tier[task.id], maker: plan.maker[task.id] }} top={view.models.lead} disabled={!free} onPick={(tier, maker) => director.setTier(task.id, tier, maker)}
                    className="border-2 border-[var(--t3)] bg-[var(--t0)] px-1.5 py-0.5 text-white enabled:cursor-pointer enabled:hover:border-white disabled:appearance-none disabled:border-transparent" />
                </td>
                <td>{task.needs.map((id) => code(plan, id)).join(", ")}</td><td>{task.goal}</td>
              </tr>
            );
          })}
          {checked ? fixed(ui.check, "review", ui.checkGoal, partsDone ? "done" : parts.includes("checking") ? "checking" : "todo", ui.every) : null}
          {fixed(ui.merge, "lead", ui.mergeGoal, plan.status[FINAL] === "checking" ? "done" : plan.status[FINAL], ui.check)}
          {checked ? fixed(ui.last, "review", ui.lastGoal, plan.status[FINAL] === "checking" || plan.status[FINAL] === "done" ? plan.status[FINAL] : "todo", ui.merge) : null}
        </tbody>
      </table>
      <div className="flex flex-wrap items-start gap-x-8 gap-y-3 border-t border-[var(--t2)] px-4 pt-3 pb-16 text-[15px]">
        {plan.job.assumed.length ? <p className="max-w-[70ch] min-w-0 flex-1 basis-72"><span className="text-white">{ui.assumed}:</span> {plan.job.assumed.join(". ")}.</p> : null}
        {view.phase === "asking" && !started ? <button type="button" onClick={() => director.approve()} className="bg-[var(--hot)] px-5 py-1.5 text-base font-semibold text-[var(--on-hot)] hover:bg-[var(--hot2)]">{ui.run}</button> : null}
      </div>
    </div>
  );
}

/** What they are making, while they make it. The result comes first once it is there. */
function Papers({ director, view, plan }: { director: Director; view: View; plan: Plan }) {
  const { ui } = view.look;
  const [open, setOpen] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);
  const paper = (id: string) => { const it = director.papers[id]; return it?.draft ?? it?.output ?? null; };
  const sheet = (id: string) => <Sheet output={paper(id)!} review={ui.review} parts={id === FINAL && plan.status[FINAL] === "done" ? finished(director, plan) : []} />;
  const file = (id: string) => (id === FINAL ? ui.result : plan.job.tasks.find((task) => task.id === id)?.file ?? "");
  const owner = (id: string): Role => (id === FINAL ? "lead" : plan.owner[id]);
  const waits = (id: string) => {
    const task = plan.job.tasks.find((item) => item.id === id);
    return plan.status[id] === "waiting" ? `${ui.waitsFor} ${task?.needs.map(file).join(", ")}` : plan.status[id] === "doing" ? ui.reading : ui.notStarted;
  };
  const ids = plan.job.tasks.map((task) => task.id);
  const cards = plan.status[FINAL] === "todo" ? ids : [FINAL, ...ids];
  const list = useRef<HTMLUListElement>(null);
  const merging = cards.length > ids.length;
  useEffect(() => { if (merging) list.current?.scrollTo({ left: 0, behavior: "smooth" }); }, [merging]);

  return (
    <>
      <ul ref={list} className="grid h-full snap-x auto-cols-[82%] grid-flow-col gap-3 overflow-x-auto p-3 sm:auto-cols-[45%] lg:auto-cols-[minmax(14.5rem,1fr)]">
        {cards.map((id) => {
          const content = paper(id);
          const missed = director.papers[id]?.missed;
          return (
            <li key={id} className="flex min-h-0 min-w-0 snap-start flex-col">
              <button type="button" disabled={!content} onClick={() => setOpen(id)} aria-label={`${ui.open} ${file(id)}`} className="flex h-9 w-full shrink-0 items-center gap-2 px-2.5 text-left font-medium text-[#1c1e2c]" style={{ background: person(owner(id)).ink }}>
                <span className="min-w-0 truncate">{file(id)}</span><span className="ml-auto shrink-0 text-[15px]">{ui.status[plan.status[id]]}</span>{content ? <Maximize2 size={15} className="shrink-0" /> : null}
              </button>
              {content ? (
                <div className={cn("f6-paper min-h-0 flex-1 overflow-y-auto", plan.status[id] === "fixing" && "outline-[3px] -outline-offset-[3px] outline-[#ff8d85]")}>{sheet(id)}{missed ? <p className="m-3 border-[3px] border-[#a12f2f] p-2 font-semibold text-[#a12f2f]">{ui.unchecked} {missed}</p> : null}</div>
              ) : <p className="grid min-h-0 flex-1 place-items-center border-2 border-t-0 border-dashed border-[var(--t3)] p-4 text-center">{waits(id)}</p>}
            </li>
          );
        })}
      </ul>
      <dialog ref={dialog} onClose={() => setOpen(null)} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }} aria-label={open ? file(open) : undefined} className="f6-term m-auto w-[min(36rem,calc(100vw-2rem))] border-[3px] border-[var(--ink)] p-0 backdrop:bg-[#14151f]/80">
        {open && plan.status[open] ? (
          <div className="flex max-h-[85vh] flex-col">
            <div className="flex h-12 shrink-0 items-center pl-4 font-medium text-[#1c1e2c]" style={{ background: person(owner(open)).ink }}>
              <span className="mr-auto min-w-0 truncate">{file(open)}, {person(owner(open)).name}</span>
              {open === FINAL && plan.status[FINAL] === "done" ? <button type="button" aria-label={ui.download} title={ui.download} onClick={() => save(director, plan)} className="grid size-12 place-items-center hover:bg-[#1c1e2c] hover:text-white"><Download /></button> : null}
              <button type="button" aria-label={ui.close} onClick={() => dialog.current?.close()} className="grid size-12 place-items-center hover:bg-[#1c1e2c] hover:text-white"><X /></button>
            </div>
            <div className="f6-paper min-h-[24rem] overflow-y-auto text-[19px]">{paper(open) ? sheet(open) : null}</div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

/** The map while they work, then the files once there is something to read. */
function Work({ director, view, spin, picked, onPick }: { director: Director; view: View; spin: string; picked: string | null; onPick: (id: string | null) => void }) {
  const { ui } = view.look;
  const { plan } = view;
  const words = lesson(view.look.lang);
  const [chosen, setChosen] = useState<"flow" | "board" | "papers" | "cost" | null>(null);
  const over = view.phase === "merging" || view.phase === "done";
  useEffect(() => setChosen(null), [over]);
  // Someone picked in the room wants to see the map.
  useEffect(() => { if (picked) setChosen("flow"); }, [picked]);
  const tab = chosen ?? (over ? "papers" : "flow");
  return (
    <section id="papers" aria-label={ui.papers} className="flex h-[29rem] min-w-0 flex-col border-t-2 border-[var(--t2)] xl:h-auto xl:min-h-0 xl:flex-1">
      {plan ? (
        <>
          <div role="group" aria-label={ui.papers} className="flex h-10 shrink-0 overflow-x-auto border-b-2 border-[var(--t2)] [scrollbar-width:none]">
            {(["flow", "board", "papers", "cost"] as const).map((id) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setChosen(id)} className="shrink-0 px-3 font-medium whitespace-nowrap hover:text-white aria-pressed:bg-[var(--t5)] aria-pressed:text-white sm:px-4">{id === "flow" ? words.flow : id === "cost" ? <>{words.cost.tab} <Total view={view} /></> : ui[id]}</button>)}
          </div>
          <div className="min-h-0 flex-1">{tab === "flow" ? <Flow director={director} view={view} plan={plan} picked={picked} onPick={onPick} /> : tab === "board" ? <Board director={director} view={view} plan={plan} spin={spin} /> : tab === "cost" ? <Bill view={view} /> : <Papers director={director} view={view} plan={plan} />}</div>
        </>
      ) : <p className="grid flex-1 place-items-center px-6 text-center"><span className="max-w-[44ch]">{ui.empty}<Session view={view} /></span></p>}
    </section>
  );
}

/** You and the lead on the left, the room and its terminal on the right, the work itself underneath. */
export function Terminal({ director, view, server, followed, follow, onWatch }: { director: Director; view: View; server: Server | null | undefined; followed: Role | null; follow: RefObject<Role | null>; onWatch: (id: Role | null) => void }) {
  const [beat, setBeat] = useState(0);
  const [fast, setFast] = useState(false);
  const [sound, setSound] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const job = view.plan?.job;
  useEffect(() => setPicked(null), [job]);
  const { ui, id } = view.look;
  // Drafts and progress live in the director; look at them eight times a second.
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setBeat((n) => n + 1); }, 125);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { director.rate = 1; setFast(false); }, [director, id]);
  const spin = director.still ? "*" : SPIN[beat % SPIN.length];
  const over = "absolute top-2 bg-[var(--t0)] hover:text-white";

  return (
    <div className={cn("f6-term grid border-y-[3px] border-[var(--ink)] xl:grid-cols-[25rem_minmax(0,1fr)] min-[112rem]:h-[55rem] min-[112rem]:grid-cols-[28rem_minmax(0,1fr)]", id === "night" ? "xl:h-[54rem]" : "xl:h-[47rem]")} style={{ "--who": `${Math.max(7, ...STAFF.map(({ name }) => name.length)) + 0.5}ch` } as CSSProperties}>
      <Chat director={director} view={view} server={server} spin={spin} />
      <div className="flex min-h-0 min-w-0 flex-col border-t-2 border-[var(--t2)] xl:border-t-0">
        <div className={cn("flex shrink-0 flex-col md:flex-row min-[112rem]:h-[27rem]", id === "night" ? "md:h-[27rem]" : "md:h-[18rem]")}>
          <div className={cn("relative shrink-0 min-[112rem]:w-[54rem]", id === "night" ? "md:w-[64%]" : "md:w-[min(36rem,60%)]")}>
            <Office director={director} follow={follow} className={id === "night" ? "h-[27rem] md:h-full" : "h-[18rem] md:h-full"} label={ui.room} onPick={(who) => { if (view.plan) setPicked(partOf(view.plan, who)); }} />
            {id === "night" ? (
              <button type="button" aria-pressed={!sound} aria-label="Tắt tiếng" title="Tắt tiếng" onClick={() => { director.sound = !sound; setSound(!sound); }} className={cn(over, "right-2 grid size-9 place-items-center text-white/80")}>{sound ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
            ) : id === "farm" ? (
              <div className="absolute top-2 left-2 flex gap-2">
                <button type="button" disabled={view.striking} onClick={() => director.hurry()} className="flex items-center gap-1.5 bg-[var(--t0)] px-3 py-1.5 font-semibold text-white enabled:hover:bg-[var(--hot)] disabled:opacity-60"><FastForward size={17} />{ui.hurry}</button>
                <button type="button" onClick={() => director.treat()} className={cn("flex items-center gap-1.5 px-3 py-1.5 font-semibold", view.striking ? "bg-[#f2c94c] text-[#2a1a12]" : "bg-[var(--t0)] text-white hover:bg-[#f2c94c] hover:text-[#2a1a12]")}><Gift size={17} />{ui.treat}</button>
              </div>
            ) : <button type="button" aria-pressed={fast} aria-label={ui.hurry} title={ui.hurry} onClick={() => { director.rate = fast ? 1 : 3; setFast(!fast); }} className={cn(over, "right-2 grid size-10 place-items-center aria-pressed:bg-[var(--cool)] aria-pressed:text-[#1c1e2c]")}><FastForward size={18} /></button>}
          </div>
          <Shell director={director} view={view} followed={followed} onWatch={onWatch} spin={spin} />
        </div>
        <Work director={director} view={view} spin={spin} picked={picked} onPick={setPicked} />
      </div>
    </div>
  );
}
