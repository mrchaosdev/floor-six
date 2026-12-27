import { useState } from "react";
import { ArrowLeft, History, Trash2 } from "lucide-react";
import { takeaway } from "@/content/takeaway";
import type { Lang } from "@/team/jobs";
import { dropJob, pastJobs, type Finished } from "@/team/past";
import { Sheet } from "../Sheet";
import { Card, TakeHome } from "../TakeHome";

/** The jobs you did before, a press away. Nothing shows until there is one. */
export function Past({ lang, className }: { lang: Lang; className?: string }) {
  const words = takeaway(lang);
  const [jobs, setJobs] = useState(pastJobs);
  const [list, setList] = useState(false);
  const [open, setOpen] = useState<Finished | null>(null);
  if (!jobs.length && !list) return null;
  const when = (at: number) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" }).format(at);
  return (
    <>
      <button type="button" onClick={() => { setJobs(pastJobs()); setList(true); }} className={className}><History size={19} aria-hidden className="shrink-0" />{words.past} ({jobs.length})</button>
      {list ? (
        <Card title={open ? open.ask : words.past} close={words.close} onClose={() => { setList(false); setOpen(null); }}>
          {open ? (
            <div className="past-open [&:has([data-fill])>.f6-paper]:hidden">
              <button type="button" autoFocus onClick={() => setOpen(null)} className="mb-3 flex min-h-11 items-center gap-2 font-semibold underline decoration-2 underline-offset-4 hover:no-underline"><ArrowLeft size={19} aria-hidden />{words.back}</button>
              <div className="past-paper f6-paper mb-6 border-2 border-[var(--ink)]"><Sheet output={open.final} parts={open.parts} review={takeaway(open.lang).check} /></div>
              <TakeHome job={open} onEdit={setOpen} />
            </div>
          ) : (
            <>
              <p>{words.pastWhy}</p>
              <ul className="mt-3 grid gap-2">
                {jobs.map((job) => (
                  <li key={job.at} className="flex border-2 border-[var(--ink)]">
                    <button type="button" onClick={() => setOpen(job)} className="min-h-14 min-w-0 flex-1 px-3 py-2 text-left leading-tight hover:bg-[var(--soft)]"><b className="block font-semibold [overflow-wrap:anywhere]">{job.ask}</b><span className="text-base">{when(job.at)}, {job.real ? words.real : words.demo}</span></button>
                    <button type="button" aria-label={`${words.remove}: ${job.ask}`} title={words.remove} onClick={() => setJobs(dropJob(job.at))} className="grid w-12 shrink-0 place-items-center border-l-2 border-[var(--ink)] hover:bg-[var(--ink)] hover:text-white"><Trash2 size={18} aria-hidden /></button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      ) : null}
    </>
  );
}
