import { useRef, useState } from "react";
import { ArrowRight, Check, Copy, RotateCcw, X } from "lucide-react";
import { checkerDev } from "@/content/checker-dev";
import { cn } from "@/lib/cn";
import type { Lang } from "@/team/jobs";
import { CODE, DevCode, TINT } from "./DevCode";

const paper = "border-[3px] border-[var(--ink)] bg-white";

/** Six changes in code to check against the job. One of them is fine. */
export function DevChecker({ lang }: { lang: Lang }) {
  const words = checkerDev(lang);
  const { rounds } = words;
  const [at, setAt] = useState(0);
  /** The lines tried in this round. Null stands for "this change is fine". */
  const [tried, setTried] = useState<(number | null)[]>([]);
  const [shown, setShown] = useState(false);
  const [score, setScore] = useState(0);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const round = rounds[at];
  const hits = (line: number | null) => (line === null ? !round.wrong.length : round.wrong.includes(line));
  const found = round !== undefined && tried.some(hits);
  const open = found || shown;

  const guess = (line: number | null) => {
    if (open || tried.includes(line)) return;
    if (hits(line) && !tried.length) setScore(score + 1);
    setTried([...tried, line]);
  };
  const go = (to: number) => {
    setAt(to); setTried([]); setShown(false); setCopied(null);
    if (to === 0) setScore(0);
    // The button that was pressed is gone, so the focus moves to what replaced it.
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };
  const copy = async () => { try { await navigator.clipboard.writeText(words.prompt); setCopied("yes"); } catch { setCopied("no"); } };

  return (
    <section id="check-code" lang={lang} className="dev-checker scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-10 sm:px-8 lg:py-12">
      <div className="dev-checker-body grid gap-x-12 gap-y-6 xl:grid-cols-[22rem_minmax(0,1fr)] min-[100rem]:grid-cols-[29rem_minmax(0,1fr)]">
        <div className="dev-checker-intro">
          <h2 className="f6-big text-[clamp(2.3rem,3.2vw,3.2rem)]">{words.title}</h2>
          {round ? <p className="mt-2 max-w-[80ch]">{words.intro}</p> : null}
        </div>
        {round ? (
          <div className="dev-checker-round min-w-0">
            <div className="dev-checker-title flex items-baseline justify-between gap-4">
              <h3 ref={heading} tabIndex={-1} className="f6-big text-3xl outline-none">{round.name}</h3>
              <span className="font-semibold whitespace-nowrap">{words.round(at + 1, rounds.length)}</span>
            </div>
            <div className="dev-checker-papers mt-2 grid items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <div className={cn("dev-checker-job", paper, "p-4 sm:p-5")}><p className="font-semibold">{words.job}</p><p className="mt-1 text-lg leading-snug">{round.job}</p></div>
              <div className={cn("dev-checker-change min-w-0", paper)}>
                <p className={cn(CODE, "border-b-[3px] border-[var(--ink)] px-4 py-2 font-semibold")}>{round.path}</p>
                <ul aria-label={words.tap} className="grid gap-1 p-2">
                  {round.lines.map((line, i) => {
                    const [sign] = line;
                    const slip = open && round.wrong.includes(i), fine = tried.includes(i) && !slip;
                    if (sign === " ") return <li key={i} className={cn(CODE, "flex min-h-8 items-center gap-2 border-2 border-transparent px-2")}><DevCode line={line} signs={words.signs} /></li>;
                    return (
                      <li key={i}>
                        <button type="button" disabled={open || fine} onClick={() => guess(i)} className={cn(CODE, "flex min-h-11 w-full items-center gap-2 border-2 px-2 py-1 text-left", TINT[sign], slip ? "border-[var(--ink)] font-bold" : open || fine ? "border-transparent" : "border-[var(--ink)]/30 hover:border-[var(--ink)]")}>
                          <DevCode line={line} signs={words.signs} end={slip ? <span className="grid size-7 shrink-0 place-items-center bg-[var(--hot)] text-[var(--on-hot)]"><X size={20} aria-hidden /></span> : open || fine ? <Check size={20} aria-hidden className="shrink-0" /> : null} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
            <div className="dev-checker-foot mt-4 flex flex-col gap-x-6 gap-y-3 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-5 max-md:border-t-[3px] max-md:border-[var(--ink)] max-md:bg-[var(--soft)] max-md:px-5 max-md:py-3 lg:min-h-14 lg:flex-row-reverse lg:items-center lg:justify-end">
              <div role="status" className="dev-checker-answer max-w-[62ch] text-lg leading-snug empty:hidden md:min-h-7 md:empty:block">
                {open ? <p><b className="font-semibold">{found ? words.right : words.shown}</b> {round.why}</p> : tried.length ? <p>{tried.at(-1) === null ? words.slipThere : round.wrong.length ? words.fine : words.allFine}</p> : null}
              </div>
              <div className="dev-checker-buttons flex shrink-0 flex-wrap gap-3">
                {open
                  ? <button type="button" onClick={() => go(at + 1)} className="f6-key flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg">{at === rounds.length - 1 ? words.finish : words.next}<ArrowRight size={19} aria-hidden /></button>
                  : <>
                      <button type="button" disabled={tried.includes(null)} onClick={() => guess(null)} className="f6-key plain min-h-11 px-5 py-1.5 text-lg disabled:opacity-50">{words.none}</button>
                      {tried.length ? <button type="button" onClick={() => setShown(true)} className="min-h-11 px-3 text-lg font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{words.show}</button> : null}
                    </>}
              </div>
            </div>
          </div>
        ) : (
          <div className="dev-checker-end grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div className="dev-checker-score">
              <h3 ref={heading} tabIndex={-1} className="f6-big text-4xl leading-none outline-none sm:text-5xl">{words.score(score, rounds.length)}</h3>
              <p className="mt-4 text-xl leading-snug">{words.lesson}</p>
              <div className="dev-checker-share mt-6 flex flex-wrap gap-3">
                <button type="button" onClick={() => void copy()} className="f6-key flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg"><Copy size={18} aria-hidden />{words.copy}</button>
                <button type="button" onClick={() => go(0)} className="f6-key plain flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg"><RotateCcw size={18} aria-hidden />{words.again}</button>
              </div>
              <p role="status" className="mt-4 min-h-7 font-semibold">{copied === "yes" ? words.copied : copied === "no" ? words.copyFailed : null}</p>
            </div>
            <pre tabIndex={0} className={cn(paper, "max-h-96 overflow-y-auto p-4 font-[inherit] text-lg leading-snug whitespace-pre-wrap sm:p-5")}>{words.prompt}</pre>
          </div>
        )}
      </div>
    </section>
  );
}
