import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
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

/** Says what is going on right now and why it is done that way. */
export function Guide({ director, view }: { director: Director; view: View }) {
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
  const list = useRef<HTMLOListElement>(null);
  // On a phone the steps do not all fit, so bring the current one along. Only sideways: the page itself stays put.
  useEffect(() => {
    const it = list.current?.children[Math.max(0, now)] as HTMLElement | undefined;
    if (it) list.current!.scrollTo({ left: it.offsetLeft - 20, behavior: director.still ? "auto" : "smooth" });
  }, [now, director]);
  const alone = view.away.includes("review");
  const shown = picked ?? now;
  const running = view.phase === "planning" || view.phase === "working" || view.phase === "merging";

  return (
    <section aria-label={words.guide} className="border-t-[3px] border-[var(--ink)] bg-[var(--cool)] text-[#1c1e2c]">
      <ol ref={list} className="relative flex overflow-x-auto border-b-2 border-[var(--ink)] [scrollbar-width:none]">
        {words.steps.map(([name], i) => (
          <li key={name} className="shrink-0 grow border-r-2 border-[var(--ink)] last:border-r-0">
            <button type="button" aria-pressed={picked === i} aria-current={now === i ? "step" : undefined} onClick={() => setPicked(picked === i ? null : i)}
              className={cn("flex h-11 w-full items-center gap-2 px-4 font-semibold whitespace-nowrap", now === i ? "bg-[var(--ink)] text-white" : "hover:bg-white/50", picked === i && "underline decoration-[3px] underline-offset-4")}>
              <span className="f6-big text-2xl">{i + 1}</span>{name}
            </button>
          </li>
        ))}
      </ol>
      <div className="flex min-h-[4.5rem] flex-wrap items-center gap-x-8 gap-y-2 px-5 py-2.5 sm:px-8">
        <p aria-live="polite" className="min-w-0 flex-1 basis-80 text-lg leading-snug font-medium">{shown < 0 ? words.idle : alone && picked === null && shown === 5 ? words.unchecked : words.steps[shown][1]}</p>
        {running || view.paused ? <button type="button" onClick={() => director.pause(!view.paused)} className="f6-key plain mb-1 flex shrink-0 items-center gap-2 px-3 py-1">{view.paused ? <Play size={17} /> : <Pause size={17} />}{view.paused ? words.go : words.pause}</button> : null}
        {view.phase === "done" && !view.live ? <button type="button" onClick={() => director.setHired("review", alone)} className="f6-key plain mb-1 px-3 py-1 text-left">{alone ? words.again : words.bold}</button> : null}
      </div>
    </section>
  );
}
