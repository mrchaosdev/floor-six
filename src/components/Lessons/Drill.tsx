import { useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import type { Course, Drill as Lesson } from "@/content/course";
import { cn } from "@/lib/cn";
import { learn } from "@/team/progress";

/** One short lesson. Pressing a line tells you at once whether it fits, and why. */
export function Drill({ lesson, words, n }: { lesson: Lesson; words: Course; n: number }) {
  const { id, title, task, lines, end, start } = lesson;
  const [tried, setTried] = useState<number[]>([]);
  const all = lines.filter(([, fits]) => fits).length;
  const found = tried.filter((i) => lines[i][1]).length;
  const done = found === all;
  const last = tried.at(-1);
  const press = (i: number) => {
    const next = [...tried, i];
    setTried(next);
    if (next.filter((one) => lines[one][1]).length === all) learn(id);
  };
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="drill flex scroll-mt-16 flex-col gap-3 border-[3px] border-[var(--ink)] bg-white p-4 text-[var(--ink)]">
      <div className="drill-head flex items-baseline justify-between gap-4">
        <h2 id={`${id}-title`} className="f6-big text-3xl">{n}. {title}</h2>
        <span className="shrink-0 text-base font-semibold">{words.found(found, all)}</span>
      </div>
      <p className="leading-snug">{task}</p>
      {start ? <p className="bg-[var(--soft)] px-3 py-2 leading-snug"><b className="font-semibold">{words.request}:</b> {[start, ...tried.filter((i) => lines[i][1]).map((i) => lines[i][0])].join(", ")}.</p> : null}
      <ul className="grid gap-1.5">
        {lines.map(([text, fits, why], i) => {
          const open = tried.includes(i) || done;
          return (
            <li key={text}>
              <button type="button" aria-disabled={open} onClick={() => { if (!open) press(i); }} className={cn("flex min-h-11 w-full items-center gap-3 border-2 px-3 py-1.5 text-left leading-snug", !open ? "border-[var(--ink)] hover:bg-[var(--cool)]" : fits ? "cursor-default border-[var(--ink)] bg-[var(--cool)]" : "cursor-default border-[var(--ink)]/25")}>
                {open ? fits ? <Check aria-hidden size={20} className="shrink-0" /> : <X aria-hidden size={20} className="shrink-0" /> : <span aria-hidden className="size-5 shrink-0 border-2 border-current" />}
                <span className="min-w-0"><span className="font-semibold">{text}</span>{open ? <span className="block text-base">{why}</span> : null}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">{done ? end : last === undefined ? "" : `${lines[last][1] ? words.yes : words.no} ${lines[last][2]}`}</p>
      {done ? (
        <div className="drill-end mt-auto flex items-center justify-between gap-4 bg-[var(--ink)] px-3 py-2.5 text-white">
          <p className="leading-snug font-semibold">{end}</p>
          <button type="button" aria-label={`${words.again}: ${title}`} title={words.again} onClick={() => setTried([])} className="grid size-11 shrink-0 place-items-center border-2 border-current hover:bg-white hover:text-[var(--ink)]"><RotateCcw aria-hidden size={19} /></button>
        </div>
      ) : null}
    </section>
  );
}
