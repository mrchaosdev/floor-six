import { useRef, useState } from "react";
import { ArrowRight, Check, Copy, RotateCcw, X } from "lucide-react";
import { checker } from "@/content/checker";
import { cn } from "@/lib/cn";
import type { Lang } from "@/team/jobs";
import { learn } from "@/team/progress";

const paper = "border-[3px] border-[var(--ink)] p-4 sm:p-5";

/** Four drafts to check against their source, so the checker's job makes sense from the inside. */
export function Checker({ lang }: { lang: Lang }) {
  const words = checker(lang);
  const { rounds } = words;
  const [at, setAt] = useState(0);
  /** The lines tried in this round. Null stands for "nothing is wrong". */
  const [tried, setTried] = useState<(number | null)[]>([]);
  const [shown, setShown] = useState(false);
  const [score, setScore] = useState(0);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const round = rounds[at];
  const found = round !== undefined && tried.includes(round.wrong);
  const open = found || shown;
  const last = tried.at(-1);

  const guess = (line: number | null) => {
    if (open || tried.includes(line)) return;
    if (line === round.wrong && !tried.length) setScore(score + 1);
    setTried([...tried, line]);
  };
  const go = (to: number) => {
    setAt(to); setTried([]); setShown(false); setCopied(null);
    if (to === 0) setScore(0);
    if (to === rounds.length) learn("check");
    // The button that was pressed is gone, so the focus moves to what replaced it.
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };
  const copy = async () => { try { await navigator.clipboard.writeText(words.prompt); setCopied("yes"); } catch { setCopied("no"); } };

  return (
    <section id="check" className="checker scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--cool)] px-5 py-10 sm:px-8 lg:py-12">
      <div className="checker-body grid gap-x-12 gap-y-6 xl:grid-cols-[22rem_minmax(0,1fr)] min-[100rem]:grid-cols-[29rem_minmax(0,1fr)]">
        <div className="checker-intro">
          <h2 className="f6-big text-[clamp(2.3rem,3.2vw,3.2rem)]">{words.title}</h2>
          {round ? <p className="mt-2 max-w-[80ch]">{words.intro}</p> : null}
        </div>
        {round ? (
          <div className="checker-round">
            <div className="checker-title flex items-baseline justify-between gap-4">
              <h3 ref={heading} tabIndex={-1} className="f6-big text-3xl outline-none">{round.name}</h3>
              <span className="font-semibold whitespace-nowrap">{words.round(at + 1, rounds.length)}</span>
            </div>
            <div className="checker-papers mt-2 grid items-start gap-4 md:grid-cols-2">
              <div className={cn("checker-source", paper, "bg-[var(--soft)]")}>
                <p className="font-semibold">{words.source}</p>
                <h4 className="f6-big text-2xl">{round.source[0]}</h4>
                <ul className="mt-2 grid gap-1">
                  {round.source[1].map((line, i) => <li key={line} className={cn("flex min-h-11 items-center px-3 text-lg", open && i === round.proof && "bg-[var(--ink)] font-semibold text-white")}>{line}</li>)}
                </ul>
              </div>
              <div className={cn("checker-draft", paper, "bg-white")}>
                <p className="font-semibold">{words.draft}</p>
                <h4 className="f6-big text-2xl">{round.draft[0]}</h4>
                <ul aria-label={words.tap} className="mt-2 grid gap-1">
                  {round.draft[1].map((line, i) => {
                    const slip = open && i === round.wrong;
                    const fine = tried.includes(i) && !slip;
                    return (
                      <li key={line}>
                        <button type="button" disabled={open || fine} onClick={() => guess(i)} className={cn("flex min-h-11 w-full items-center justify-between gap-3 border-2 px-3 py-1 text-left text-lg", slip ? "border-[var(--ink)] bg-[var(--hot)] font-semibold text-[var(--on-hot)]" : open || fine ? "border-transparent" : "border-[var(--ink)]/30 hover:border-[var(--ink)] hover:bg-[var(--soft)]")}>
                          <span className="min-w-0">{line}</span>
                          {slip ? <X size={22} aria-hidden className="shrink-0" /> : fine || open ? <Check size={20} aria-hidden className="shrink-0" /> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
            <div className="checker-foot mt-4 flex flex-col gap-x-6 gap-y-3 max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-5 max-md:border-t-[3px] max-md:border-[var(--ink)] max-md:bg-[var(--cool)] max-md:px-5 max-md:py-3 lg:min-h-14 lg:flex-row-reverse lg:items-center lg:justify-end">
            <div role="status" className="checker-answer empty:hidden md:min-h-7 md:empty:block max-w-[62ch] text-lg leading-snug">
              {open ? <p><b className="font-semibold">{found ? words.right : words.shown}</b> {round.why}</p> : last !== undefined ? <p>{last === null ? words.slipThere : words.matches}</p> : null}
            </div>
            <div className="checker-buttons flex shrink-0 flex-wrap gap-3">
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
          <div className="checker-end grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div className="checker-score">
              <h3 ref={heading} tabIndex={-1} className="f6-big text-4xl leading-none outline-none sm:text-5xl">{words.score(score, rounds.length)}</h3>
              <p className="mt-4 text-xl leading-snug">{words.lesson}</p>
              <div className="checker-share mt-6 flex flex-wrap gap-3">
                <button type="button" onClick={() => void copy()} className="f6-key flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg"><Copy size={18} aria-hidden />{words.copy}</button>
                <button type="button" onClick={() => go(0)} className="f6-key plain flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg"><RotateCcw size={18} aria-hidden />{words.again}</button>
              </div>
              <p role="status" className="mt-4 min-h-7 font-semibold">{copied === "yes" ? words.copied : copied === "no" ? words.copyFailed : null}</p>
            </div>
            <pre tabIndex={0} className={cn(paper, "max-h-96 bg-white overflow-y-auto font-[inherit] text-lg leading-snug whitespace-pre-wrap")}>{words.prompt}</pre>
          </div>
        )}
      </div>
    </section>
  );
}
