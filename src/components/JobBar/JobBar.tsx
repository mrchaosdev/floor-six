import { ArrowRight } from "lucide-react";
import { pageWords } from "@/content/pages";
import { cn } from "@/lib/cn";
import { to } from "@/lib/address";
import type { View } from "@/team/director";
import { useSentence } from "../Guide";

/** The job goes on while you read another page. This says how far it is, and takes you back to it. */
export function JobBar({ view }: { view: View }) {
  const sentence = useSentence(view);
  const words = pageWords(view.look.lang);
  const { phase, plan } = view;
  const status = plan ? plan.job.tasks.map((task) => plan.status[task.id]) : [];
  const done = phase === "done" ? status.length : status.filter((it) => it === "done").length;
  const yours = phase === "done" || phase === "asking" || view.stuck.length > 0;
  return (
    <a href={to("work")} className={cn("sticky bottom-0 z-30 flex min-h-14 items-center gap-4 border-t-[3px] border-[var(--ink)] px-5 py-2 sm:px-8", yours ? "bg-[var(--hot2)] text-[var(--on-hot)]" : "bg-[var(--t0)] text-white")}>
      <span role="status" className="line-clamp-2 min-w-0 flex-1 leading-tight font-semibold">{phase === "done" ? words.done : sentence}</span>
      {status.length && phase !== "done" ? (
        <span className="flex shrink-0 items-center gap-3 max-sm:hidden">
          <span aria-hidden className="h-3 w-40 border-2 border-current"><i className="block h-full origin-left bg-current transition-transform" style={{ transform: `scaleX(${done / status.length})` }} /></span>
          {words.parts(done, status.length)}
        </span>
      ) : null}
      <span className="flex shrink-0 items-center gap-1.5 font-semibold underline decoration-2 underline-offset-4">{words.back}<ArrowRight aria-hidden size={19} /></span>
    </a>
  );
}
