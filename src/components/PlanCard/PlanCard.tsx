import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { lesson } from "@/content/lesson";
import type { View } from "@/team/director";
import type { OwnPlan } from "@/team/own";
import { PlanMap } from "./PlanMap";

/** A plan somebody can take in at a glance. Buttons go at the bottom and stay in sight. */
export function PlanCard({ view, plan, title, onClose, children }: { view: View; plan: OwnPlan | null; title: string; onClose: () => void; children?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const words = lesson(view.look.lang).own.share;
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-label={title} onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }} className="plan-card m-auto max-h-none w-[min(46rem,calc(100vw-1.5rem))] max-w-none border-[3px] border-[var(--ink)] bg-white p-0 text-left text-[18px] text-[var(--ink)] backdrop:bg-[#14151f]/80">
      <div className="plan-card-body flex max-h-[min(54rem,calc(100dvh-1.5rem))] flex-col">
        <div className="plan-card-title flex shrink-0 items-center border-b-[3px] border-[var(--ink)] bg-[var(--cool)] pl-5 font-semibold">
          <span className="mr-auto py-2.5">{title}</span>
          <button type="button" aria-label={words.close} onClick={() => dialog.current?.close()} className="grid size-12 place-items-center hover:bg-[var(--ink)] hover:text-white"><X /></button>
        </div>
        <div className="plan-card-map min-h-0 overflow-y-auto px-5 py-5">{plan ? <PlanMap view={view} plan={plan} /> : <p className="py-4 text-xl font-semibold">{words.broken}</p>}</div>
        {children ? <div className="plan-card-buttons flex shrink-0 flex-wrap items-center gap-x-3 gap-y-3 border-t-[3px] border-[var(--ink)] px-5 pt-4 pb-5">{children}</div> : null}
      </div>
    </dialog>
  );
}
