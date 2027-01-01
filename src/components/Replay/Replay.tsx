import { useEffect, useMemo, useState } from "react";
import { Pause, Play, StepBack, StepForward } from "lucide-react";
import { cn } from "@/lib/cn";
import { PAINT } from "@/lib/paint";
import { replayWords } from "@/content/replay";
import { FINAL, type Director, type Plan, type View } from "@/team/director";
import { jump, lengthOf, paperAt } from "@/team/film";
import { STAFF, person } from "@/team/staff";
import { Sheet } from "../Sheet";
import { Entry } from "../Workspace/Entry";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
/** Seconds the whole run takes when it plays, so ten minutes do not take ten minutes. */
const PLAYS = 24;

/** The whole run once more. Drag to a moment and see who was busy, what every paper said, and why it came back. */
export function Replay({ director, view, plan }: { director: Director; view: View; plan: Plan }) {
  const { ui, lang } = view.look;
  const words = replayWords(lang);
  const { film } = director;
  const { bars, lines } = view;
  const all = useMemo(() => lengthOf(film, bars, lines), [film, bars, lines]);
  // The first time something came back is the best place to begin.
  const [now, setNow] = useState(() => film.backs[0]?.at ?? 0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    let frame = 0, before = performance.now();
    const step = (time: number) => {
      const more = ((time - before) / 1000) * Math.max(1, all / PLAYS);
      before = time;
      setNow((old) => Math.min(all, old + more));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, all]);
  useEffect(() => { if (now >= all) setPlaying(false); }, [now, all]);
  const go = (to: number | null) => { if (to !== null) { setPlaying(false); setNow(to); } };
  const [before, after] = [jump(film, now, -1), jump(film, now, 1)];
  const ids = [...plan.job.tasks.map(({ id }) => id), FINAL];
  const said = lines.filter(({ at }) => at <= now).slice(-7);
  const key = "flex min-h-11 items-center gap-2 border-2 border-[var(--t4)] px-3 font-semibold text-white hover:bg-[var(--t5)] disabled:opacity-50 lg:min-h-9";

  return (
    <div className="replay flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3 font-['Bai_Jamjuree'] text-[16px]">
      <div className="replay-controls flex shrink-0 flex-wrap items-center gap-2">
        <button type="button" onClick={() => { if (now >= all) setNow(0); setPlaying(!playing); }} className={key}>{playing ? <Pause aria-hidden size={17} /> : <Play aria-hidden size={17} />}{playing ? words.pause : words.play}</button>
        {film.backs.length ? (
          <>
            <button type="button" disabled={before === null} onClick={() => go(before)} className={key}><StepBack aria-hidden size={17} />{words.back}</button>
            <button type="button" disabled={after === null} onClick={() => go(after)} className={key}>{words.next}<StepForward aria-hidden size={17} /></button>
          </>
        ) : <p>{words.none}</p>}
        <p className="ml-auto text-white tabular-nums">{words.at(clock(now), clock(all))}</p>
      </div>
      <div className="replay-body grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(20rem,1fr)_minmax(0,1.6fr)_minmax(16rem,.8fr)]">
        <section aria-label={words.people} className="replay-people min-w-0">
          <div className="replay-slider relative ml-[var(--who)]">
            {film.backs.map(({ at, id }) => <i key={`${at}${id}`} aria-hidden className="absolute top-0 h-3 w-1 -translate-x-1/2 bg-[#ff8d85]" style={{ left: `${(at / all) * 100}%` }} />)}
            <input type="range" min={0} max={all} step={0.1} value={now} aria-label={words.time} aria-valuetext={words.at(clock(now), clock(all))} onChange={(event) => go(Number(event.target.value))} className="replay-range block h-11 w-full cursor-pointer accent-[var(--hot)]" />
          </div>
          <div className="replay-bars relative bg-[#e9e7f1]">
            {STAFF.filter(({ id }) => !view.away.includes(id)).map(({ id, name, ink }) => {
              const busy = bars.find((bar) => bar.who === id && bar.from <= now && (bar.to ?? all) > now);
              return (
                <div key={id} className="replay-person grid grid-cols-[var(--who)_minmax(0,1fr)] items-center border-b border-[var(--t2)]">
                  <span className="truncate bg-[var(--t1)] py-1 pr-2 leading-tight" style={{ color: ink }}>{name}<span className="block truncate text-[13px] text-[var(--t4)]">{busy ? ui.kinds[busy.kind] : words.idle}</span></span>
                  <div className="replay-track relative h-9">{bars.filter((bar) => bar.who === id).map((bar) => <i key={`${bar.from}${bar.label}`} title={bar.label} className={cn("absolute top-1.5 h-6 border border-[#26283a]", bar.from > now && "opacity-35")} style={{ left: `${(bar.from / all) * 100}%`, width: `max(3px, ${(((bar.to ?? all) - bar.from) / all) * 100}%)`, background: PAINT[bar.kind] }} />)}</div>
                </div>
              );
            })}
            <i aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#a12f2f]" style={{ left: `calc(var(--who) + (100% - var(--who)) * ${now / all})` }} />
          </div>
        </section>
        <ul className="replay-papers flex min-h-[15rem] min-w-0 snap-x gap-2 overflow-x-auto lg:min-h-0">
          {ids.map((id) => {
            const { status, output, version, problem } = paperAt(film, id, now);
            const task = plan.job.tasks.find((one) => one.id === id);
            return (
              <li key={id} className="flex min-h-0 w-[75%] shrink-0 snap-start flex-col sm:w-[40%] lg:w-[15rem] lg:grow">
                <p className="flex shrink-0 items-baseline gap-2 px-2 py-1 leading-tight font-semibold text-[#26283a]" style={{ background: person(task ? plan.owner[id] : "lead").ink }}><span className="min-w-0 truncate">{task?.title ?? ui.result}</span><span className="ml-auto shrink-0 text-[14px]">{ui.status[status]}{version > 1 ? `, ${words.version(version)}` : ""}</span></p>
                {problem ? <p className="shrink-0 bg-[#a12f2f] px-2 py-1 leading-tight font-semibold text-white">{words.sent} {problem}</p> : null}
                {output ? <div role="group" aria-label={task?.title ?? ui.result} tabIndex={0} className="replay-paper f6-paper min-h-0 flex-1 overflow-y-auto text-[15px]"><Sheet output={output} review={ui.review} /></div> : <p className="grid min-h-0 flex-1 place-items-center border-2 border-t-0 border-dashed border-[var(--t3)] p-3 text-center">{words.nothing}</p>}
              </li>
            );
          })}
        </ul>
        <section aria-label={words.log} className="replay-log min-h-0 min-w-0 overflow-hidden font-[M_PLUS_1_Code] text-[14px] leading-snug"><h3 className="pb-1 font-semibold text-white">{words.log}</h3>{said.map((line) => <Entry key={line.id} line={line} sentBack={ui.status.fixing} />)}</section>
      </div>
    </div>
  );
}
