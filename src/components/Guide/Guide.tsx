import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import { lesson } from "@/content/lesson";

/** Which of the six steps the floor is at, or -1 before there is a job. */
function stepOf({ phase, plan }: View): number {
  if (phase === "planning") return 0;
  if (phase === "asking") return 1;
  if (phase === "merging") return 4;
  if (phase === "done") return 5;
  if (phase !== "working" || !plan) return -1;
  return Object.values(plan.status).some((status) => status === "checking" || status === "fixing") ? 3 : 2;
}

/** Long enough to read a step before the next one takes its place. */
const HOLD = 4500;

/** Says what is going on right now and why it is done that way, in one bar. Extra buttons go at its end. */
export function Guide({ director, view, children }: { director: Director; view: View; children?: ReactNode }) {
  const words = lesson(view.look.lang);
  const real = stepOf(view);
  const [now, setNow] = useState(real);
  const [picked, setPicked] = useState<number | null>(null);
  const since = useRef(-HOLD);
  useEffect(() => {
    if (real === now) return;
    // Your yes and the end of a job are not worth waiting for.
    const wait = real <= 1 || real === 5 ? 0 : Math.max(0, HOLD - (performance.now() - since.current));
    const timer = setTimeout(() => { since.current = performance.now(); setNow(real); }, wait);
    return () => clearTimeout(timer);
  }, [real, now]);
  const alone = view.away.includes("review");
  const shown = picked ?? now;
  const running = view.phase === "planning" || view.phase === "working" || view.phase === "merging";

  return (
    <section aria-label={words.guide} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-b-[3px] border-[var(--ink)] bg-[var(--cool)] px-2 py-1.5 text-[#1c1e2c] [grid-area:guide] lg:min-h-[4.25rem] sm:gap-x-4 lg:flex-nowrap">
      {/* Only the step you are at has its name out, so the six of them fit in one short row. A phone has no room even for that, so it goes before the explanation. */}
      <ol className="flex w-full shrink-0 border-2 border-[var(--ink)] sm:w-auto">
        {words.steps.map(([name], i) => (
          <li key={name} className={cn("border-r-2 border-[var(--ink)] last:border-r-0", i === Math.max(0, shown) ? "grow" : "")}>
            <button type="button" title={name} aria-label={`${i + 1} ${name}`} aria-pressed={picked === i} aria-current={now === i ? "step" : undefined} onClick={() => setPicked(picked === i ? null : i)}
              className={cn("flex h-11 w-full min-w-11 items-center justify-center gap-2 px-2 font-semibold whitespace-nowrap lg:h-10 lg:min-w-9", now === i ? "bg-[var(--ink)] text-white" : "hover:bg-white/50", picked === i && "underline decoration-[3px] underline-offset-4")}>
              <span className="f6-big text-2xl">{i + 1}</span>{i === Math.max(0, shown) ? <span className="max-sm:hidden">{name}</span> : null}
            </button>
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="min-w-0 flex-1 basis-40 text-[15px] leading-snug font-medium sm:basis-56 sm:text-[16px]">{shown >= 0 ? <b className="sm:hidden">{words.steps[shown][0]}. </b> : null}{shown < 0 ? words.idle : alone && picked === null && shown === 5 ? words.unchecked : words.steps[shown][1]}</p>
      <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
        {running || view.paused ? <button type="button" title={view.paused ? words.go : words.pause} onClick={() => director.pause(!view.paused)} className="f6-key plain mb-1 flex min-h-11 min-w-11 items-center justify-center gap-2 px-2 sm:px-3">{view.paused ? <Play size={17} /> : <Pause size={17} />}<span className="max-sm:sr-only">{view.paused ? words.go : words.pause}</span></button> : null}
        {view.phase === "done" && !view.live ? <button type="button" title={alone ? words.again : words.bold} onClick={() => director.setHired("review", alone)} className="f6-key plain mb-1 grid min-h-11 min-w-11 place-items-center px-2 text-left text-[15px] leading-tight sm:max-w-[15rem] sm:px-3"><RotateCcw aria-hidden size={18} className="sm:hidden" /><span className="max-sm:sr-only">{alone ? words.again : words.bold}</span></button> : null}
        {children}
      </div>
    </section>
  );
}
