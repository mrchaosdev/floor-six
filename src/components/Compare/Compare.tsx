import { useMemo } from "react";
import { takeaway } from "@/content/takeaway";
import { compare, marked, type Piece } from "@/team/compare";
import type { Finished, Version } from "@/team/past";

/** The version before and the one now, next to each other. Signs and lines say what changed, colour only helps. */
export function Compare({ job, before, onDone }: { job: Finished; before: Version; onDone: () => void }) {
  const words = takeaway(job.lang);
  const papers = useMemo(() => compare(before, job, words.whole), [before, job, words.whole]);
  const count = papers.reduce((sum, { changes }) => sum + changes.length, 0);
  const line = (pieces: Piece[], sign: "−" | "+") => (pieces.length ? (
    <p className="flex gap-2 leading-snug [overflow-wrap:anywhere]"><b aria-hidden className="w-3 shrink-0 text-center">{sign}</b>
      <span className="min-w-0">{pieces.map(({ text, changed }, i) => (!changed ? <span key={i}>{text}</span> : sign === "−" ? <del key={i} className="bg-[#ffd9d6] decoration-2">{text}</del> : <ins key={i} className="bg-[#d3f0cf] font-semibold decoration-2 underline-offset-2">{text}</ins>))}</span></p>
  ) : <p className="opacity-60">{sign === "−" ? words.wasNot : words.isNot}</p>);
  return (
    <div className="compare grid gap-4 text-[17px]">
      <div className="compare-bar sticky -top-5 z-10 -mx-5 -mt-5 flex items-center gap-3 border-b-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-2">
        <h3 className="mr-auto font-semibold">{words.changes(count)}</h3>
        <button type="button" onClick={onDone} className="f6-key mb-1 min-h-11 px-5">{words.filled}</button>
      </div>
      {before.ask !== job.ask ? <p className="leading-snug"><b className="font-semibold">{words.was}:</b> {before.ask}<br /><b className="font-semibold">{words.now}:</b> {job.ask}</p> : null}
      {papers.map(({ file, changes }) => (
        <section key={file} className="compare-paper border-2 border-[var(--ink)]">
          <h4 className="border-b-2 border-[var(--ink)] bg-[var(--cool)] px-3 py-1.5 font-semibold">{file}</h4>
          <div className="compare-heads hidden grid-cols-2 border-b-2 border-[var(--ink)]/25 font-semibold sm:grid"><span className="px-3 py-1">− {words.was}</span><span className="border-l-2 border-[var(--ink)]/25 px-3 py-1">+ {words.now}</span></div>
          <ul>
            {changes.map((change, i) => { const [old, now] = marked(change); return <li key={i} className="grid border-b-2 border-[var(--ink)]/25 last:border-b-0 sm:grid-cols-2 [&>*]:px-3 [&>*]:py-1.5 sm:[&>*+*]:border-l-2 sm:[&>*+*]:border-[var(--ink)]/25">{line(old, "−")}{line(now, "+")}</li>; })}
          </ul>
        </section>
      ))}
    </div>
  );
}
