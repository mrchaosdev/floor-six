import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk } from "@/dev/desk";
import { guideOf } from "@/dev/guide";
import { isConnected } from "@/dev/makers";
import { useSettings } from "@/dev/settings";
import { STAGES, stageOf, type Stage } from "@/dev/stage";
import { DevGuide } from "../DevGuide";

/** Where this job is on its way, and the one thing to do now. Every step leads to the place it is about. */
export function DevSteps() {
  const { link, book, project, committed, makers: { makers }, words: { steps: say }, open, goTo, showDiff } = useDesk();
  const stage = stageOf(book, Boolean(project.git?.dirty) && !committed);
  const { at, word, yours } = stage;
  // Git tells of the new files a moment after the job is taken. Until then nobody can say that all is done.
  const state = book?.job.state, before = useRef(state);
  const [settled, setSettled] = useState(true);
  useEffect(() => {
    if (before.current === state) return;
    before.current = state;
    setSettled(false);
    const timer = setTimeout(() => setSettled(true), 1500);
    return () => clearTimeout(timer);
  }, [state]);
  const guide = useSettings().guide ? guideOf(stage, link.demo || !makers || isConnected(makers)) : null;
  const now = STAGES.indexOf(at);
  const go: Record<Stage, (() => void) | null> = {
    give: () => goTo("you"),
    approve: book?.plan ? () => open("plan") : null,
    work: book ? () => goTo("team") : null,
    take: book && Object.keys(book.files).length ? () => showDiff(null) : null,
    commit: project.git ? () => goTo("git") : null,
  };
  return (
    <section aria-label={say.title} className="dev-steps flex-none px-3 pb-3">
      <ol className="grid grid-cols-5">
        {STAGES.map((id, n) => {
          const done = n < now, here = n === now, way = go[id];
          return (
            <li key={id} aria-current={here ? "step" : undefined} className="relative">
              {n ? <i aria-hidden className={cn("absolute top-[11px] right-1/2 h-0.5 w-full", n <= now ? "bg-[var(--green)]" : "bg-[var(--t5)]")} /> : null}
              <button type="button" disabled={!way} onClick={() => way?.()} className="relative z-10 grid w-full justify-items-center gap-0.5 enabled:hover:text-white">
                <b className={cn("grid size-6 place-items-center text-[12px] font-semibold", here && yours ? "bg-[var(--sun)] text-[#14182f]" : here ? "bg-[var(--t2)] text-white" : done ? "bg-[var(--green)] text-[#14182f]" : "bg-[var(--t5)] text-[var(--dim)]")}>{done ? <Check size={13} strokeWidth={3} aria-label={say.done} /> : n + 1}</b>
                <span className={cn("text-[12px] whitespace-nowrap", here ? "font-semibold text-white" : "text-[var(--dim)]")}>{say.names[id]}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {guide ? <DevGuide step={guide === "end" && (!settled || state !== before.current) ? "take" : guide} /> : <p role="status" className={cn("mt-1.5", yours ? "text-white" : "")}>{link.demo && at === "give" ? say.demo : say.now[word]}</p>}
    </section>
  );
}
