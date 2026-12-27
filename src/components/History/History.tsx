import { useState } from "react";
import { RotateCcw, Search, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { takeaway } from "@/content/takeaway";
import type { Lang } from "@/team/jobs";
import { dropJob, lostJobs, pastJobs } from "@/team/past";
import { Origin, Sheet } from "../Sheet";
import { Ticking } from "../Todo";
import { TakeHome } from "../TakeHome";
import { findJobs } from "./find";

/** The jobs you did before: the list, the paper and what you can do with it, side by side. */
export function History({ lang, onRedo, onGone }: { lang: Lang; onRedo: (ask: string) => void; /** The last one was removed. */ onGone: () => void }) {
  const words = takeaway(lang);
  const [jobs, setJobs] = useState(pastJobs);
  const [text, setText] = useState("");
  const [at, setAt] = useState<number | null>(null);
  const found = findJobs(jobs, text);
  // On a wide screen the newest one lies open already. On a phone the list would then be out of sight.
  const open = found.find((job) => job.at === at) ?? found[0];
  const [ask, setAsk] = useState<{ at: number; text: string } | null>(null);
  const again = open && ask?.at === open.at ? ask.text : open?.ask ?? "";
  const when = (time: number) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit" }).format(time);
  const drop = (time: number) => { const left = dropJob(time); setJobs(left); if (!left.length) onGone(); };
  const pick = (time: number) => {
    setAt(time);
    if (!matchMedia("(min-width: 64rem)").matches) requestAnimationFrame(() => document.getElementById("f6-past-open")?.scrollIntoView({ block: "start" }));
  };
  const lost = lostJobs();
  return (
    <section id="f6-past" aria-label={words.past} className="history scroll-mt-[67px] border-b-[3px] border-[var(--ink)] bg-[var(--soft)] text-[var(--t0)]">
      <div className="history-top flex flex-wrap items-center gap-x-5 gap-y-2 border-b-[3px] border-[var(--ink)] bg-[var(--cool)] px-4 py-2 text-[var(--ink)] xl:px-8">
        <h2 className="f6-big text-[2rem]">{words.past} ({jobs.length})</h2>
        <label className="flex min-w-0 flex-1 items-center gap-2 border-[3px] border-[var(--ink)] bg-white pl-2.5 sm:max-w-[26rem]"><Search size={19} aria-hidden className="shrink-0" /><span className="sr-only">{words.find}</span>
          <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder={words.find} className="h-10 w-full min-w-0 bg-transparent pr-2 text-[17px] placeholder:text-[#5d6078]" /></label>
        <p className="text-base">{words.pastWhy}</p>
      </div>
      {lost ? <p role="alert" className="border-b-[3px] border-[var(--ink)] bg-[#ffe7a3] px-4 py-2 font-semibold text-[#26283a] xl:px-8">{words.lost(lost)}</p> : null}
      <div className={cn("history-body", "grid lg:h-[clamp(30rem,calc(100svh-9rem),56rem)] lg:grid-cols-[20rem_minmax(0,1.1fr)_minmax(0,1fr)] xl:grid-cols-[25rem_minmax(0,1.1fr)_minmax(0,1fr)]", "lg:[&:has([data-fill])]:grid-cols-[20rem_minmax(0,1fr)] [&:has([data-fill])_.history-paper]:hidden")}>
        <ul className="max-h-[22rem] min-h-0 overflow-y-auto border-[var(--ink)] max-lg:border-b-[3px] lg:max-h-none lg:border-r-[3px]">
          {found.map((job) => (
            <li key={job.at} className="flex border-b-2 border-[var(--ink)]/25">
              <button type="button" aria-pressed={job.at === open?.at} onClick={() => pick(job.at)} className="min-h-14 min-w-0 flex-1 px-4 py-2 text-left leading-tight hover:bg-[var(--cool)] aria-pressed:bg-white xl:pl-8">
                <b className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">{job.ask}</b><span className="text-base">{when(job.at)}, {job.real ? words.real : words.demo}</span>
              </button>
              <button type="button" aria-label={`${words.remove}: ${job.ask}`} title={words.remove} onClick={() => drop(job.at)} className="grid w-12 shrink-0 place-items-center hover:bg-[var(--ink)] hover:text-white"><Trash2 size={18} aria-hidden /></button>
            </li>
          ))}
          {found.length ? null : <li className="p-4 xl:pl-8">{words.none}</li>}
        </ul>
        {open ? (
          <>
            <div key={`paper${open.at}`} id="f6-past-open" className="history-paper f6-paper min-h-0 scroll-mt-[67px] border-[var(--ink)] max-lg:border-b-[3px] lg:overflow-y-auto lg:border-r-[3px]"><Origin lang={open.lang} real={open.real} edited={open.edited} /><Ticking value={open.at}><Sheet output={open.final} parts={open.parts} review={takeaway(open.lang).check} /></Ticking></div>
            <div key={open.at} className="history-use relative min-h-0 bg-white p-5 text-[var(--ink)] lg:overflow-y-auto">
              <form className="history-again mb-6" onSubmit={(event) => { event.preventDefault(); if (again.trim()) onRedo(again.trim()); }}>
                <label className="block text-xl font-semibold">{words.again}<textarea value={again} rows={2} maxLength={600} onChange={(event) => setAsk({ at: open.at, text: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} className="mt-2 block field-sizing-content min-h-12 w-full resize-none border-[3px] border-[var(--ink)] bg-white px-3 py-2 text-[17px] leading-snug font-normal" /></label>
                <button type="submit" disabled={!again.trim()} className="f6-key mt-2 mb-1 flex min-h-11 items-center gap-2 px-5 disabled:opacity-60"><RotateCcw size={18} aria-hidden />{words.redoIt}</button>
              </form>
              <TakeHome job={open} onEdit={() => setJobs(pastJobs())} />
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
