import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarPlus, Check, Copy, FileSpreadsheet, FileText, FileType, GitCompareArrows, Link, PencilLine, Printer, type LucideIcon } from "lucide-react";
import { takeaway } from "@/content/takeaway";
import { toMarkdown } from "@/team/outputs";
import { blanks, tidy, write, type Path } from "@/team/fill";
import { keepJob, pastJobs, versionOf, type Finished } from "@/team/past";
import { datesOf, toIcs } from "@/team/export/ics";
import { fileName, save } from "@/team/export/save";
import { Compare } from "../Compare";
import { Origin, Sheet } from "../Sheet";
import { Ticking } from "../Todo";
import { Words } from "../Word";
import { Fill } from "./Fill";

/** Everything you can do with a result once the team is done: keep it, or do it again with your own facts in a free chat. */
export function TakeHome({ job: given, filling = false, onEdit }: { job: Finished; /** Open the paper to write on straight away. */ filling?: boolean; onEdit?: (job: Finished) => void }) {
  // What you wrote on it before comes first.
  const [job, setJob] = useState(() => pastJobs().find(({ at, edited, ask }) => at === given.at && edited && ask === given.ask) ?? tidy(given));
  const [fill, setFill] = useState(filling);
  const latest = useRef(job);
  const put = (path: Path, text: string, para?: number) => { if (!latest.current.edited) latest.current = { ...latest.current, before: versionOf(latest.current) }; latest.current = write(latest.current, path, text, para); keepJob(latest.current); setJob(latest.current); onEdit?.(latest.current); };
  const [comparing, setComparing] = useState(false);
  const words = takeaway(job.lang);
  const paper = useRef<HTMLDivElement>(null);
  /** What was copied last, or "failed". */
  const [copied, setCopied] = useState("");
  const [done, setDone] = useState<string[]>([]);
  /** The link, when the browser would not copy it. */
  const [byHand, setByHand] = useState("");
  const plain = () => toMarkdown(job.final, job.parts, words.check);
  // Whoever gets the text without the page still has to know where it comes from.
  const [origin, meaning] = job.real ? words.origin.real : words.origin.sample;
  const text = () => `> ${origin}. ${meaning}${job.edited ? ` ${words.origin.edited}` : ""}\n\n${plain()}`;
  // An AI that does it again should start from what you filled in.
  const prompt = () => (job.edited ? `${job.prompt}\n\n${words.mineToo}\n\n${plain()}` : job.prompt);

  const copy = async (what: string, write: () => Promise<void>) => {
    try { await write(); setCopied(what); setDone((list) => (list.includes(what) ? list : [...list, what])); } catch { setCopied("failed"); }
  };
  const copyAll = () => copy("all", async () => {
    // Word processors take the headings and tables, everything else takes the text.
    const kinds = { "text/plain": new Blob([text()], { type: "text/plain" }), "text/html": new Blob([paper.current?.innerHTML ?? ""], { type: "text/html" }) };
    try { await navigator.clipboard.write([new ClipboardItem(kinds)]); } catch { await navigator.clipboard.writeText(text()); }
  });
  const download = () => save(fileName(job, "md"), text(), "text/markdown");
  /** Whatever writes the file is fetched now, because most people never need it. */
  const make = async (what: string, end: string, type: string, get: () => Promise<(job: Finished) => Uint8Array>) => {
    try { save(fileName(job, end), (await get())(job), `application/vnd.openxmlformats-officedocument.${type}`); setCopied(what); } catch { setCopied("nofile"); }
  };
  const word = () => make("word", "docx", "wordprocessingml.document", async () => (await import("@/team/export/docx")).toDocx);
  const excel = () => make("excel", "xlsx", "spreadsheetml.sheet", async () => (await import("@/team/export/xlsx")).toXlsx);
  const calendar = () => { save(fileName(job, "ics"), toIcs(job), "text/calendar"); setCopied("calendar"); };
  /** On a phone the share sheet opens. Anywhere else the link is copied. */
  const link = async () => {
    let url: string | null = "";
    setByHand("");
    try {
      url = (await import("@/team/shareResult")).toResultLink(job);
      if (!url) return setCopied("long");
      if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
        try { return await navigator.share({ title: job.ask, url }); } catch (error) { if ((error as Error).name === "AbortError") return; }
      }
      await navigator.clipboard.writeText(url);
      setCopied("link");
    } catch { if (url) setByHand(url); else setCopied("failed"); }
  };
  const print = () => {
    // The title of the page becomes the name of the PDF.
    const old = document.title;
    document.title = `${"title" in job.final ? job.final.title : job.ask} (${job.real ? words.real : words.demo})`;
    window.addEventListener("afterprint", () => { document.title = old; }, { once: true });
    window.print();
  };
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(""), copied === "long" || copied === "link" ? 12_000 : 4000); return () => clearTimeout(timer); }, [copied]);

  const row = (Sign: LucideIcon, name: string, why: string, act: () => void, just = "") => (
    <li><button type="button" onClick={act} className="flex h-full min-h-14 w-full items-center gap-3 border-2 border-[var(--ink)] px-3 py-2 text-left leading-tight hover:bg-[var(--soft)]">
      {just ? <Check aria-hidden className="shrink-0" /> : <Sign aria-hidden className="shrink-0" />}
      <span><b className="block font-semibold">{just || name}</b><span className="text-base">{why}</span></span>
    </button></li>
  );

  const gaps = blanks(job);
  if (fill) return <Fill job={job} onWrite={put} onDone={() => setFill(false)} />;
  if (comparing && job.before) return <Compare job={job} before={job.before} onDone={() => setComparing(false)} />;
  return (
    <div className="take-home grid gap-6">
      <section className="take-home-keep">
        <h3 className="text-xl font-semibold">{words.mine}</h3>
        {job.real ? null : <p className="mt-1 leading-snug">{words.sample}</p>}
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {row(PencilLine, gaps ? words.fill : words.edit, words.editWhy, () => { latest.current = tidy(latest.current); setJob(latest.current); setFill(true); })}
          {row(Printer, words.print, words.printWhy, print)}
          {row(FileType, words.word, words.wordWhy, () => void word(), copied === "word" ? words.saved : "")}
          {job.parts.some(({ output }) => output.type === "table" || output.type === "chart") ? row(FileSpreadsheet, words.excel, words.excelWhy, () => void excel(), copied === "excel" ? words.saved : "") : null}
          {row(Copy, words.text, words.textWhy, () => void copyAll(), copied === "all" ? words.copied : "")}
          {row(FileText, words.file, words.fileWhy, download)}
          {row(Link, words.link, words.linkWhy, () => void link(), copied === "link" ? words.copied : "")}
          {datesOf(job).length ? row(CalendarPlus, words.calendar, words.calendarWhy, calendar, copied === "calendar" ? words.saved : "") : null}
          {job.before ? row(GitCompareArrows, words.compare, words.compareWhy, () => setComparing(true)) : null}
        </ul>
        {copied === "link" || copied === "long" ? <p role="status" className="mt-3 font-semibold">{copied === "link" ? words.linkCopied : words.tooLong}</p> : null}
        {byHand ? <label className="mt-3 block font-semibold"><span role="alert">{words.byHand}</span><input readOnly value={byHand} onFocus={(event) => event.target.select()} className="mt-1 block w-full border-2 border-[var(--ink)] bg-white px-2.5 py-2 font-normal" /></label> : null}
        {copied === "nofile" ? <p role="alert" className="mt-3 font-semibold">{words.noFile}</p> : null}
        {copied === "failed" && !job.prompt ? <p role="alert" className="mt-3 font-semibold">{words.failed}</p> : null}
      </section>
      {job.prompt ? <section className="take-home-redo -mx-5 -mb-5 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] p-5">
        <h3 className="text-xl font-semibold">{words.redo}</h3>
        <p className="mt-1 leading-snug"><Words lang={job.lang}>{words.redoWhy}</Words></p>
        <button type="button" onClick={() => void copy("prompt", () => navigator.clipboard.writeText(prompt()))} className="f6-key mt-3 mb-1 flex min-h-11 items-center gap-2 px-5 text-lg">{copied === "prompt" ? <Check size={19} aria-hidden /> : <Copy size={19} aria-hidden />}{copied === "prompt" ? words.copied : words.prompt}</button>
        {job.steps.length ? (
          <details className="mt-4">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{words.oneByOne}</summary>
            <p className="leading-snug">{words.oneByOneWhy}</p>
            <ol className="mt-3 grid gap-2">
              {job.steps.map((step, i) => (
                <li key={i} className="flex items-center gap-3 border-2 border-[var(--ink)] bg-white pl-3">
                  <span className="f6-big text-3xl">{i + 1}</span>
                  <span className="mr-auto min-w-0 py-2 leading-tight [overflow-wrap:anywhere]">{step.title}</span>
                  <button type="button" aria-label={`${words.copy} ${step.title}`} onClick={() => void copy(`step${i}`, () => navigator.clipboard.writeText(step.text))} className="flex min-h-12 shrink-0 items-center gap-2 self-stretch border-l-2 border-[var(--ink)] px-3 font-semibold hover:bg-[var(--cool)]">{done.includes(`step${i}`) ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}{done.includes(`step${i}`) ? words.copied : words.copy}</button>
                </li>
              ))}
            </ol>
          </details>
        ) : null}
        <p role="status" className="sr-only">{["word", "excel", "calendar"].includes(copied) ? words.saved : copied && !["failed", "nofile", "link", "long"].includes(copied) ? words.copied : ""}</p>
        {copied === "failed" ? <p role="alert" className="mt-3 font-semibold">{words.failed}</p> : null}
      </section> : null}
      {createPortal(<div ref={paper} aria-hidden lang={job.lang} className="take-home-print f6-print f6-paper"><Origin lang={job.lang} real={job.real} edited={job.edited} /><Ticking value={job.at}><Sheet output={job.final} parts={job.parts} review={words.check} /></Ticking></div>, document.body)}
    </div>
  );
}
