import { useRef, useState } from "react";
import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { devLessons, type DevLesson, type Task } from "@/content/dev-lessons";
import { cn } from "@/lib/cn";
import type { Lang } from "@/team/jobs";
import { CODE, DevCode, TINT } from "../DevChecker/DevCode";

const paper = "border-[3px] border-[var(--ink)] bg-white";

/** Five short lessons for the developer mode. Each ends with something to decide, and says at once how it went. */
export function DevLessons({ lang }: { lang: Lang }) {
  const words = devLessons(lang);
  const { lessons } = words;
  const [at, setAt] = useState(0);
  /** What was pressed, by lesson: the numbers of the options, or the side of each row. */
  const [pressed, setPressed] = useState<Record<string, Record<number, number>>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const lesson = lessons[at];
  const isDone = ({ id, task }: DevLesson) => { const said = pressed[id] ?? {}; return task.kind === "pick" ? task.options.some(({ right }, n) => right && n in said) : task.rows.every((_, n) => n in said); };
  const go = (to: number) => { setAt(to); requestAnimationFrame(() => heading.current?.focus()); };
  const press = (n: number, side = 0) => setPressed((old) => (n in (old[lesson.id] ?? {}) ? old : { ...old, [lesson.id]: { ...old[lesson.id], [n]: side } }));
  const last = at === lessons.length - 1, done = isDone(lesson);

  return (
    <section id="dev-lessons" lang={lang} className="dev-lessons scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--wall)] px-5 py-10 sm:px-8 lg:py-12">
      <div className="dev-lessons-body grid gap-x-12 gap-y-6 xl:grid-cols-[22rem_minmax(0,1fr)] min-[100rem]:grid-cols-[29rem_minmax(0,1fr)]">
        <div className="dev-lessons-intro">
          <h2 className="f6-big text-[clamp(2.3rem,3.2vw,3.2rem)]">{words.title}</h2>
          <p className="mt-2 max-w-[80ch]">{words.intro}</p>
          <ol aria-label={words.list} className="mt-4 grid gap-1 sm:max-xl:grid-cols-2">
            {lessons.map((one, n) => <li key={one.id}><button type="button" aria-current={n === at ? "step" : undefined} onClick={() => go(n)} className={cn("flex min-h-11 w-full items-center gap-3 border-2 px-3 py-1 text-left", n === at ? "border-[var(--ink)] bg-white font-semibold" : "border-transparent hover:border-[var(--ink)]")}><span className="f6-big w-5 shrink-0 text-2xl">{n + 1}</span><span className="min-w-0 flex-1">{one.title}</span>{isDone(one) ? <Check size={20} aria-hidden className="shrink-0" /> : null}</button></li>)}
          </ol>
        </div>
        <div className="dev-lessons-one min-w-0">
          <h3 ref={heading} tabIndex={-1} className="f6-big scroll-mt-20 text-3xl outline-none">{lesson.title}</h3>
          <div className="dev-lessons-papers mt-2 grid items-start gap-x-8 gap-y-6 lg:grid-cols-2">
            <div className="dev-lessons-text min-w-0">
              {lesson.text.map((line) => <p key={line} className="mb-3 max-w-[62ch] text-lg leading-snug">{line}</p>)}
              <Show show={lesson.show} signs={words.signs} />
            </div>
            <div className={cn("dev-lessons-task min-w-0 p-4 sm:p-5", paper)}>
              <p className="font-semibold">{words.yours}</p>
              <h4 className="f6-big text-2xl">{lesson.task.ask}</h4>
              <Do key={lesson.id} task={lesson.task} said={pressed[lesson.id] ?? {}} right={words.right} wrong={words.wrong} onPress={press} />
              {done ? (
                <div className="dev-lessons-on mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
                  {last ? <p className="text-lg font-semibold">{words.done}</p> : null}
                  <button type="button" onClick={() => { if (last) setPressed({}); go(last ? 0 : at + 1); }} className={cn("f6-key flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg", last && "plain")}>{last ? <RotateCcw size={18} aria-hidden /> : null}{last ? words.again : words.next}{last ? null : <ArrowRight size={19} aria-hidden />}</button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

type DoProps = { task: Task; said: Record<number, number>; right: string; wrong: string; onPress: (n: number, side?: number) => void };
/** The answer comes under what was pressed. A wrong one may be followed by another try. */
function Do({ task, said, right, wrong, onPress }: DoProps) {
  const answer = (good: boolean, text: string) => <p role="status" className="px-3 pt-1 pb-2 leading-snug"><b className="font-semibold">{good ? right : wrong}</b> {text}</p>;
  if (task.kind === "pick") {
    const found = task.options.some((one, n) => one.right && n in said);
    return (
      <>
        {task.about ? <p className="mt-2 border-l-[6px] border-[var(--hot)] pl-3 text-lg leading-snug">{task.about}</p> : null}
        <ul className="mt-3 grid gap-2">
          {task.options.map((one, n) => {
            const shown = n in said;
            return (
              <li key={one.text}>
                <button type="button" disabled={shown || found} onClick={() => onPress(n)} className={cn("flex min-h-11 w-full items-center gap-3 border-2 px-3 py-1.5 text-left text-lg leading-snug", one.code && CODE, shown ? (one.right ? "border-[var(--ink)] bg-[#d5edcb] font-semibold" : "border-transparent bg-[#f9d9d3]") : found ? "border-transparent" : "border-[var(--ink)]/30 hover:border-[var(--ink)] hover:bg-[var(--soft)]")}>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{one.text}</span>{shown ? (one.right ? <Check size={20} aria-hidden className="shrink-0" /> : <X size={20} aria-hidden className="shrink-0" />) : null}
                </button>
                {shown ? answer(Boolean(one.right), one.answer) : null}
              </li>
            );
          })}
        </ul>
      </>
    );
  }
  return (
    <ul className="mt-3 grid gap-2">
      {task.rows.map((row, n) => {
        const mine = said[n], shown = mine !== undefined;
        return (
          <li key={row.text} className="border-t-2 border-[var(--ink)]/20 pt-2 first:border-0">
            <div className="dev-lessons-row flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className={cn("min-w-[12rem] flex-1 text-lg leading-snug [overflow-wrap:anywhere]", row.code && CODE)}>{row.text}</span>
              <span role="group" aria-label={row.text} className="flex gap-2">
                {task.sides.map((side, i) => <button key={side} type="button" disabled={shown} aria-pressed={mine === i} onClick={() => onPress(n, i)} className={cn("flex min-h-11 items-center gap-1.5 border-2 px-3 font-semibold", !shown ? "border-[var(--ink)] hover:bg-[var(--soft)]" : row.side === i ? "border-[var(--ink)] bg-[#d5edcb]" : mine === i ? "border-transparent bg-[#f9d9d3]" : "border-transparent opacity-50")}>{side}{shown && row.side === i ? <Check size={18} aria-hidden /> : shown && mine === i ? <X size={18} aria-hidden /> : null}</button>)}
              </span>
            </div>
            {shown ? <div className="dev-lessons-answer -mx-3 pt-1">{answer(mine === row.side, row.answer)}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}

const COLORS = ["bg-[var(--hot)] text-[var(--on-hot)]", "bg-[var(--cool)]", "bg-[var(--soft)]"];
/** What the lesson is about, to look at. */
function Show({ show, signs }: { show: DevLesson["show"]; signs: { "-": string; "+": string } }) {
  if (show.kind === "two") return (
    <div className="dev-lessons-two mt-1 grid gap-3 sm:grid-cols-2">
      {show.sides.map(([title, lines], n) => <div key={title} className={cn("dev-lessons-side p-4", paper, !n && "bg-[var(--soft)]")}><p className="font-semibold">{title}</p>{lines.map((line) => <p key={line} className="mt-1 leading-snug">{line}</p>)}</div>)}
    </div>
  );
  if (show.kind === "change") return (
    <div className={cn("dev-lessons-change", paper)}>
      <p className={cn(CODE, "border-b-[3px] border-[var(--ink)] px-4 py-2 font-semibold")}>{show.path}</p>
      <ul className="p-2">{show.lines.map((line, n) => <li key={n} className={cn(CODE, "flex min-h-8 items-center gap-2 px-2", TINT[line[0]])}><DevCode line={line} signs={signs} /></li>)}</ul>
      <ol className="border-t-2 border-[var(--ink)]/20 px-4 py-2 font-semibold">{show.marks.map((mark) => <li key={mark}>{mark}</li>)}</ol>
    </div>
  );
  return (
    <div className={cn("dev-lessons-lanes grid gap-4 p-4", paper)}>
      {show.groups.map(({ title, cost, bars }) => (
        <div key={title} className="dev-lessons-group">
          <p className="flex justify-between gap-3 font-semibold">{title}{cost ? <span>{cost}</span> : null}</p>
          {bars.map(([who, from, to, what], n) => (
            <div key={who} className="dev-lessons-lane mt-1 grid grid-cols-[4.5rem_minmax(0,1fr)] items-center">
              <span>{who}</span>
              <span className="relative h-8 bg-[var(--ink)]/8"><span className={cn("absolute inset-y-0 flex items-center border-2 border-[var(--ink)] px-1.5 text-sm font-semibold whitespace-nowrap", COLORS[n % 3])} style={{ left: `${from}%`, minWidth: `${to - from}%` }}>{what}</span></span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
