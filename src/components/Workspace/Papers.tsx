import { useEffect, useRef, useState } from "react";
import { Check, Maximize2, Package, PencilLine, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { FINAL, type Director, type Plan, type View } from "@/team/director";
import { person, type Role } from "@/team/staff";
import { workspace } from "@/content/workspace";
import { planOf } from "@/team/share";
import { Origin, Sheet, Sources } from "../Sheet";
import { Ticking } from "../Todo";
import { SharePlan } from "../SharePlan";
import { takeaway } from "@/content/takeaway";
import type { Finished } from "@/team/past";
import { blanks } from "@/team/fill";
import { finished } from "./result";
import { useArrive } from "./useArrive";

/** What they are making, while they make it. The result comes first once it is there. */
export function Papers({ director, view, plan, job = null, onAnother, onTake }: { director: Director; view: View; plan: Plan; job?: Finished | null; onAnother?: () => void; onTake?: (how: "take" | "fill") => void }) {
  const { ui } = view.look;
  const [open, setOpen] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);
  const paper = (id: string) => { const it = director.papers[id]; return it?.draft ?? it?.output ?? null; };
  const sheet = (id: string) => <Ticking value={plan.status[FINAL] === "done" ? job?.at ?? null : null}><Origin lang={plan.job.lang} real={view.live} edited={Boolean(director.papers[id]?.mine)} short={id !== FINAL} />{view.live && id !== FINAL ? <Sources job={plan.job} part={id} /> : null}<Sheet output={paper(id)!} review={ui.review} parts={id === FINAL && plan.status[FINAL] === "done" ? finished(director, plan) : []} /></Ticking>;
  const file = (id: string) => (id === FINAL ? ui.result : plan.job.tasks.find((task) => task.id === id)?.title ?? "");
  const owner = (id: string): Role => (id === FINAL ? "lead" : plan.owner[id]);
  const waits = (id: string) => {
    const task = plan.job.tasks.find((item) => item.id === id);
    return plan.status[id] === "waiting" ? `${ui.waitsFor} ${task?.needs.map(file).join(", ")}` : plan.status[id] === "doing" ? ui.reading : ui.notStarted;
  };
  const ids = plan.job.tasks.map((task) => task.id);
  const cards = plan.status[FINAL] === "todo" ? ids : [FINAL, ...ids];
  const list = useRef<HTMLUListElement>(null);
  const merging = cards.length > ids.length;
  const ready = view.phase === "done" && plan.status[FINAL] === "done";
  const heading = useArrive<HTMLParagraphElement>(ready);
  const gaps = ready && job ? blanks({ final: director.papers[FINAL]!.output!, parts: finished(director, plan) }) : 0;
  const own = ready ? planOf(plan.job) : null;
  useEffect(() => { if (merging) list.current?.scrollTo({ left: 0, behavior: "smooth" }); }, [merging]);

  return (
    <>
      <div className="papers flex h-full min-h-0 flex-col">
      {ready ? (
        <div className="papers-ready flex shrink-0 flex-wrap items-start gap-x-3 gap-y-2 bg-[var(--cool)] px-3 py-2 font-['Bai_Jamjuree'] text-[var(--ink)] [&_button:focus-visible]:!outline-offset-2 [&_button:focus-visible]:!outline-[var(--ink)]">
          <p ref={heading} tabIndex={-1} className="mr-auto flex min-h-11 outline-none items-center gap-2 text-xl font-semibold"><Check aria-hidden strokeWidth={3} />{workspace(view.look).ready}</p>
          {job && onTake ? <button type="button" onClick={() => onTake("take")} className="f6-key mb-1 flex min-h-11 items-center gap-2 px-4"><Package size={19} aria-hidden />{takeaway(job.lang).take}</button> : null}
          {job && onTake && gaps ? <button type="button" onClick={() => onTake("fill")} className="f6-key plain mb-1 flex min-h-11 items-center gap-2 px-4"><PencilLine size={19} aria-hidden />{takeaway(job.lang).fill}</button> : null}
          {own ? <SharePlan view={view} plan={own} className="f6-key plain min-h-11" /> : null}
          {onAnother ? <button type="button" onClick={onAnother} className="f6-key plain mb-1 min-h-11 px-4">{workspace(view.look).another}</button> : null}
        </div>
      ) : null}
      <ul ref={list} className="flex min-h-0 flex-1 snap-x gap-3 overflow-x-auto p-3">
        {cards.map((id) => {
          const content = paper(id);
          const missed = director.papers[id]?.missed;
          return (
            <li key={id} className={cn("relative flex min-h-0 w-[88%] shrink-0 snap-start flex-col sm:w-[45%]", ready && id === FINAL ? "lg:w-[30rem]" : "lg:w-[20rem] lg:grow")}>
              <button type="button" disabled={!content} onClick={() => setOpen(id)} className="flex h-11 w-full shrink-0 items-center gap-2 px-2.5 text-left font-medium text-[var(--ink)] focus-visible:!outline-[var(--ink)] lg:h-9" style={{ background: person(owner(id)).ink }}>
                <span className="min-w-0 truncate"><span className="sr-only">{ui.open} </span>{file(id)}</span><span className="ml-auto shrink-0 text-[15px]">{ui.status[plan.status[id]]}</span>{content ? <Maximize2 size={15} className="shrink-0" /> : null}
              </button>
              {content ? (
                <div role="group" aria-label={file(id)} tabIndex={0} className={cn("papers-paper", "f6-paper min-h-0 flex-1 overflow-y-auto", plan.status[id] === "fixing" && "outline-[3px] -outline-offset-[3px] outline-[#ff8d85]")}>{sheet(id)}{missed ? <p className="m-3 border-[3px] border-[#a12f2f] p-2 font-semibold text-[#a12f2f]">{ui.unchecked} {missed}</p> : null}</div>
              ) : <p className="grid min-h-0 flex-1 place-items-center border-2 border-t-0 border-dashed border-[var(--t3)] p-4 text-center">{waits(id)}</p>}
            </li>
          );
        })}
      </ul>
      </div>
      <dialog ref={dialog} onClose={() => setOpen(null)} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }} aria-label={open ? file(open) : undefined} className="papers-dialog f6-term m-auto w-[min(36rem,calc(100vw-2rem))] border-[3px] border-[var(--ink)] p-0 backdrop:bg-[#14151f]/80">
        {open && plan.status[open] ? (
          <div className="papers-open flex max-h-[85vh] flex-col">
            <div className="papers-open-title flex h-12 shrink-0 items-center pl-4 font-medium text-[var(--ink)] [&_button:focus-visible]:!outline-[var(--ink)]" style={{ background: person(owner(open)).ink }}>
              <span className="mr-auto min-w-0 truncate">{file(open)}, {person(owner(open)).name}</span>
              <button type="button" aria-label={ui.close} onClick={() => dialog.current?.close()} className="grid size-12 place-items-center hover:bg-[var(--ink)] hover:text-white"><X /></button>
            </div>
            <div role="group" aria-label={file(open)} tabIndex={0} className="papers-open-paper f6-paper min-h-[24rem] overflow-y-auto text-[19px]">{paper(open) ? sheet(open) : null}</div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
