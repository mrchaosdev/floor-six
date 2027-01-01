import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { ArrowUp, Check, Printer } from "lucide-react";
import type { ClassLesson } from "@/content/class";
import { learnedWords } from "@/content/learned";
import { cn } from "@/lib/cn";
import type { Lang } from "@/team/jobs";
import { forgetLearned, useLearned } from "@/team/progress";

/** One sentence from every lesson that was done, to print and keep. `lessons` are the ones on this page. */
export function Learned({ lang, lessons, titles }: { lang: Lang; lessons: readonly ClassLesson[]; titles: Record<ClassLesson, string> }) {
  const words = learnedWords(lang);
  const learned = useLearned();
  const [asking, setAsking] = useState(false);
  const [printing, setPrinting] = useState(false);
  const done = lessons.filter((id) => learned.includes(id));
  const print = () => {
    // The sheet is only there while it is printed, so printing a result elsewhere does not bring it along.
    flushSync(() => setPrinting(true));
    const old = document.title;
    document.title = words.title;
    window.addEventListener("afterprint", () => { document.title = old; setPrinting(false); }, { once: true });
    window.print();
  };
  const link = "min-h-11 font-semibold underline decoration-2 underline-offset-4 hover:no-underline";
  return (
    <section id="learned" aria-labelledby="learned-title" className="learned scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-10 sm:px-8 lg:py-12">
      <div className="learned-head flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="learned-intro">
          <h2 id="learned-title" className="f6-big text-[clamp(2.3rem,3.2vw,3.2rem)]">{words.title}</h2>
          <p className="mt-2 max-w-[80ch]">{done.length === lessons.length ? words.all : words.intro}</p>
        </div>
        <div className="learned-count grid w-full max-w-sm gap-1.5">
          <p role="status" className="font-semibold">{words.found(done.length, lessons.length)}</p>
          <div aria-hidden className="learned-bar flex gap-1">{lessons.map((id) => <span key={id} className={cn("h-4 flex-1 border-2 border-[var(--ink)]", done.includes(id) ? "bg-[var(--ink)]" : "bg-white")} />)}</div>
        </div>
      </div>
      <ol className="mt-5 grid gap-3 md:grid-cols-2 min-[90rem]:grid-cols-4">
        {lessons.map((id) => {
          const has = done.includes(id);
          return (
            <li key={id} className={cn("flex flex-col gap-1 border-[3px] border-[var(--ink)] p-4 text-[var(--ink)]", has ? "bg-white" : "border-dashed")}>
              <span className="flex items-center gap-2 font-semibold">{has ? <Check aria-hidden size={20} className="shrink-0" /> : null}{titles[id]}</span>
              {has ? <span className="text-lg leading-snug">{words.rules[id]}</span> : <a href={`#${id}`} className={cn("flex items-center gap-1.5", link)}>{words.open}<span className="sr-only">. {words.go}: {titles[id]}</span><ArrowUp aria-hidden size={18} /></a>}
            </li>
          );
        })}
      </ol>
      <div className="learned-foot mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        <button type="button" disabled={!done.length} onClick={print} className="f6-key flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg disabled:opacity-60"><Printer aria-hidden size={19} />{words.print}</button>
        {!done.length ? null : asking
          ? <><button type="button" autoFocus onClick={() => { forgetLearned(); setAsking(false); }} className={link}>{words.sure}</button><button type="button" onClick={() => setAsking(false)} className={link}>{words.stay}</button></>
          : <button type="button" onClick={() => setAsking(true)} className={link}>{words.clear}</button>}
        <p className="text-base">{words.kept}</p>
      </div>
      {printing ? createPortal(
        <div lang={lang} className="learned-sheet f6-print f6-paper">
          <h1 style={{ fontSize: "26pt", fontWeight: 700 }}>{words.title}</h1>
          <ol style={{ marginTop: "8mm" }}>{done.map((id) => <li key={id} style={{ borderTop: "1.5pt solid", padding: "4mm 0" }}><b>{titles[id]}</b><br /><span style={{ fontSize: "15pt" }}>{words.rules[id]}</span></li>)}</ol>
          <p style={{ borderTop: "1.5pt solid", paddingTop: "4mm" }}>{words.from}</p>
        </div>, document.body) : null}
    </section>
  );
}
