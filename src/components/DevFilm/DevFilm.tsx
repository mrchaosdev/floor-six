import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Check, FlaskConical, GitMerge, Pause, Play, RotateCcw, Undo2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { clock, useDesk } from "@/dev/desk";
import { callOf, faceOf, inkOf } from "@/dev/faces";
import { filmOf, linesAt, until, type MarkKind } from "@/dev/film";
import type { AgentState } from "@/dev/wire";
import { news, useTell } from "../DevLog";
import { Portrait } from "../Portrait";

const SPEEDS = [1, 4, 16];
/** Milliseconds between two pictures of the film. */
const BEAT = 60;
/** The log below shows the last ones only. */
const LINES = 60;
const LOOKS: Record<AgentState, string> = { waiting: "bg-[var(--t5)]", thinking: "bg-[var(--blue)]", working: "bg-[var(--green)]", asking: "bg-[var(--sun)]", paused: "bg-[var(--t2)]", done: "bg-transparent", stopped: "bg-transparent", failed: "bg-[var(--red)]" };
const SHOWN: AgentState[] = ["thinking", "working", "waiting", "asking", "failed"];
const SIGNS: Record<MarkKind, [LucideIcon, string]> = { red: [FlaskConical, "bg-[var(--red)]"], back: [Undo2, "bg-[var(--red)]"], green: [FlaskConical, "bg-[var(--green)]"], good: [Check, "bg-[var(--green)]"], merged: [GitMerge, "bg-[var(--blue)]"] };

/** A job from the beginning, like a film: who did what at which time, what went wrong, and why it came back. Nothing here changes the job. */
export function DevFilm() {
  const { book, words } = useDesk();
  return book && book.log.length > 1 ? <Film key={book.job.id} book={book} /> : <p className="grid h-full place-items-center p-4 text-[var(--dim)]">{words.board.none}</p>;
}

function Film({ book }: { book: NonNullable<ReturnType<typeof useDesk>["book"]> }) {
  const { words, showDiff } = useDesk();
  const { film: say, agents: people } = words;
  const film = useMemo(() => filmOf(book), [book]);
  const lines = useMemo(() => { const kept = new Set(news(book.log)); return book.log.map((line, n) => ({ line, n })).filter(({ line }) => kept.has(line)); }, [book.log]);
  const [time, setTime] = useState(0);
  const [plays, setPlays] = useState(true);
  const [speed, setSpeed] = useState(4);
  const ended = time >= film.length;
  useEffect(() => {
    if (!plays || ended) return;
    let last = performance.now();
    const timer = setInterval(() => { const now = performance.now(), more = (now - last) * speed; last = now; setTime((old) => Math.min(film.length, old + more)); }, BEAT);
    return () => clearInterval(timer);
  }, [plays, speed, ended, film.length]);
  const press = () => { if (ended) { setTime(0); setPlays(true); } else setPlays(!plays); };
  /** To a moment, and it stays there to be looked at. */
  const go = (to: number) => { setTime(Math.max(0, Math.min(film.length, to))); setPlays(false); };
  const click = (event: MouseEvent<HTMLElement>) => { const box = event.currentTarget.getBoundingClientRect(); go(((event.clientX - box.left) / box.width) * film.length); };

  const come = linesAt(film, time);
  const at = (moment: number) => `${(moment / film.length) * 100}%`;
  const tell = useTell();
  const past = lines.filter(({ n }) => n < come).slice(-LINES);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const host = box.current; if (host) host.scrollTop = host.scrollHeight; }, [come]);
  const backs = book.log.flatMap(({ body }, n) => (body.kind === "review" && !body.review.passed ? [{ n, review: body.review }] : []));
  const parts = book.plan?.parts ?? [];
  const Sign = ended ? RotateCcw : plays ? Pause : Play;
  const does = ended ? say.again : plays ? say.pause : say.play;

  return (
    <div className="dev-film @container flex h-full min-h-0 flex-col">
      <div className="dev-film-keys flex flex-none flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2">
        <button type="button" onClick={press} className="key"><Sign size={14} aria-hidden />{does}</button>
        <input type="range" min={0} max={film.length} step={Math.max(1, film.length / 200)} value={time} aria-label={say.where} aria-valuetext={clock(book.log[Math.max(0, come - 1)].at)} onChange={(event) => go(event.target.valueAsNumber)} className="min-w-24 flex-1 accent-[var(--sun)]" />
        <time className="code text-[12px]">{clock(book.log[Math.max(0, come - 1)].at)}</time>
        <span role="group" aria-label={say.speed} className="flex border border-[var(--t2)]">{SPEEDS.map((one) => <button key={one} type="button" aria-pressed={speed === one} onClick={() => setSpeed(one)} className={cn("px-2 py-0.5 pointer-coarse:min-h-11", speed === one ? "bg-[var(--sun)] font-semibold text-[#14182f]" : "hover:bg-[var(--t5)]")}>{one}×</button>)}</span>
      </div>
      <div className="dev-film-lanes max-h-[55%] flex-none overflow-y-auto border-b px-3 py-2">
        <ul>
          {film.lanes.map(({ agent, spans, doings }) => {
            const now = until(spans, time, ({ from }) => from), doing = until(doings, time, (one) => one.at)?.text;
            return (
              <li key={agent.id} className="grid grid-cols-[minmax(7rem,13rem)_minmax(0,1fr)] items-center gap-3">
                <div className="dev-film-who flex min-w-0 items-center gap-2 py-1">
                  <Portrait id={faceOf(agent)} size={1.5} off={!now || now.state === "waiting" || now.state === "stopped"} />
                  <span className="min-w-0"><b className="block truncate font-semibold" style={{ color: inkOf(agent) }}>{agent.name}</b><span className="block h-[1.4em] truncate text-[12px] text-[var(--dim)]" title={doing}>{now ? doing || people.states[now.state] : ""}</span></span>
                </div>
                <div onClick={click} className="dev-film-track relative h-full min-h-11 cursor-pointer">
                  {spans.map(({ from, to, state }) => <span key={from + state} title={people.states[state]} style={{ left: at(from), width: `max(1px, ${at(to - from)})` }} className={cn("absolute top-1/2 h-2.5 -translate-y-1/2", LOOKS[state], from > time && "opacity-25")} />)}
                  {film.marks.filter((mark) => mark.agent === agent.id).map(({ at: when, n, kind, text }) => { const [Icon, look] = SIGNS[kind]; const label = `${say.marks[kind]}: ${text}`; return <button key={n} type="button" onClick={(event) => { event.stopPropagation(); go(when); }} title={label} aria-label={label} style={{ left: at(when) }} className={cn("absolute top-1/2 grid size-[18px] min-h-0! -translate-x-1/2 -translate-y-1/2 place-items-center border border-[var(--t0)] text-[#14182f]", look, when > time && "opacity-30")}><Icon size={12} strokeWidth={2.6} /></button>; })}
                  <span aria-hidden style={{ left: at(time) }} className="absolute inset-y-0 w-px bg-white" />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--dim)]">{SHOWN.map((state) => <span key={state} className="flex items-center gap-1.5"><i aria-hidden className={cn("size-2.5", LOOKS[state])} />{people.states[state]}</span>)}<span className="ml-auto">{say.short}</span></p>
      </div>
      <div className="dev-film-below grid min-h-0 flex-1 grid-cols-1 grid-rows-2 @xl:grid-cols-2 @xl:grid-rows-1">
        <section aria-label={words.log.title} className="dev-film-log flex min-h-0 flex-col">
          <h3 className="flex-none px-3 pt-2 pb-1 font-semibold">{words.log.title}</h3>
          <div ref={box} tabIndex={0} role="log" aria-live="off" aria-label={words.log.title} className="dev-film-lines min-h-0 flex-1 overflow-auto px-3 pb-2">
            {past.map(({ line, n }) => { const text = tell(line), agent = ["answered", "note"].includes(line.body.kind) ? null : book.agents.find(({ id }) => id === line.agent); return text ? <p key={n} className="flex gap-2 leading-[1.6]"><time className="code shrink-0 text-[11px] leading-[1.9] text-[var(--dim)]">{clock(line.at)}</time><span className="min-w-0 break-words">{agent ? <b className="font-semibold" style={{ color: inkOf(agent) }}>{agent.name} </b> : null}{text}</span></p> : null; })}
          </div>
        </section>
        <section aria-label={say.back} className="dev-film-back flex min-h-0 flex-col border-t @xl:border-t-0 @xl:border-l">
          <h3 className="flex-none px-3 pt-2 pb-1 font-semibold">{say.back}</h3>
          <ul className="min-h-0 flex-1 overflow-auto px-3 pb-2">
            {backs.map(({ n, review }) => {
              const part = parts.find(({ id }) => id === review.part), writer = book.agents.find(({ id }) => id === part?.agent);
              return (
                <li key={n} className={cn("border-b py-2 last:border-b-0", n >= come && "opacity-45")}>
                  <button type="button" onClick={() => go(film.times[n])} className="flex w-full items-baseline gap-2 text-left hover:text-white"><b className="font-semibold" style={{ color: inkOf(writer) }}>{callOf(part?.agent ?? "", book.agents)}</b><span className="min-w-0 flex-1">{part?.title ?? review.part}</span><time className="code text-[11px] text-[var(--dim)]">{clock(book.log[n].at)}</time></button>
                  {review.notes.map((note, i) => <p key={i} className="mt-0.5">{note.path ? <button type="button" onClick={() => showDiff(part?.agent ?? null, { path: note.path!, line: note.line })} className="code min-h-0! text-[12px] text-[var(--blue)] underline">{note.path}{note.line ? `:${note.line}` : ""}</button> : null} {note.text}</p>)}
                </li>
              );
            })}
            {backs.length ? null : <li className="text-[var(--dim)]">{say.none}</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
