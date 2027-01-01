import { useEffect, useState } from "react";
import { Check, Clock, MessagesSquare, RotateCcw, TriangleAlert } from "lucide-react";
import { mishap, type Mishap as Case, type MishapWords } from "@/content/mishap";
import { cn } from "@/lib/cn";
import type { Lang } from "@/team/jobs";
import { learn } from "@/team/progress";
import { named } from "@/team/staff";

/** One thing that goes wrong. Every way can be tried, and what came of it stays next to the others. */
function Trouble({ it, words, onSolved }: { it: Case; words: MishapWords; onSolved: () => void }) {
  const [tried, setTried] = useState<number[]>([]);
  const last = tried.at(-1);
  const solved = tried.includes(it.best);
  const pick = (i: number) => {
    if (tried.includes(i)) return;
    setTried([...tried, i]);
    if (i === it.best) onSolved();
  };
  return (
    <article aria-labelledby={`mishap-${it.id}`} className="flex flex-col gap-3 border-[3px] border-[var(--ink)] bg-white p-4 text-[var(--ink)]">
      <h3 id={`mishap-${it.id}`} className="f6-big text-3xl">{it.title}</h3>
      <p className="leading-snug">{it.scene}</p>
      <div className="mishap-paper border-2 border-[var(--ink)] bg-[var(--soft)] px-3 py-2">
        <p className="text-base font-semibold">{it.paper[0]}</p>
        <ul>{it.paper[1].map((line, i) => <li key={line} className={cn("leading-snug", i === it.look && "font-semibold underline decoration-wavy decoration-2 underline-offset-4")}>{line}</li>)}</ul>
      </div>
      <p className="font-semibold">{words.what}</p>
      <ul className="grid gap-1.5">
        {it.ways.map(({ act, then, after }, i) => {
          const open = tried.includes(i), best = i === it.best;
          const Sign = best ? Check : TriangleAlert;
          return (
            <li key={act}>
              <button type="button" aria-disabled={open} onClick={() => pick(i)} className={cn("flex min-h-11 w-full items-start gap-3 border-2 border-[var(--ink)] px-3 py-2 text-left leading-snug", !open ? "hover:bg-[var(--cool)]" : best ? "cursor-default bg-[var(--cool)]" : "cursor-default bg-white")}>
                {open ? <Sign aria-hidden size={20} className="mt-0.5 shrink-0" /> : <span aria-hidden className="mt-0.5 size-5 shrink-0 border-2 border-current" />}
                <span className="min-w-0">
                  <span className="font-semibold">{act}</span>
                  {open ? (
                    <>
                      <span className="mt-1 block text-base">{then}</span>
                      <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-base font-semibold">
                        <span className="flex items-center gap-1.5"><Clock aria-hidden size={17} />{words.minutes(after.minutes)}</span>
                        <span className="flex items-center gap-1.5"><MessagesSquare aria-hidden size={17} />{words.calls(after.calls)}</span>
                        <span className="flex items-center gap-1.5">{after.slips ? <TriangleAlert aria-hidden size={17} /> : <Check aria-hidden size={17} />}{words.slips(after.slips)}</span>
                      </span>
                    </>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">{last === undefined ? "" : `${last === it.best ? words.good : words.bad} ${it.ways[last].then} ${words.minutes(it.ways[last].after.minutes)}, ${words.calls(it.ways[last].after.calls)}, ${words.slips(it.ways[last].after.slips)}.`}</p>
      {solved ? (
        <div className="mishap-rule mt-auto flex items-center justify-between gap-4 bg-[var(--ink)] px-3 py-2.5 text-white">
          <p className="leading-snug"><b className="font-semibold">{words.rule}:</b> {it.rule}</p>
          <button type="button" aria-label={`${words.again}: ${it.title}`} title={words.again} onClick={() => setTried([])} className="grid size-11 shrink-0 place-items-center border-2 border-current hover:bg-white hover:text-[var(--ink)]"><RotateCcw aria-hidden size={19} /></button>
        </div>
      ) : null}
    </article>
  );
}

/** Four bad moments of a team. You choose what to do and see what comes of it. */
export function Mishap({ lang }: { lang: Lang }) {
  const words = named(mishap(lang));
  const [solved, setSolved] = useState<string[]>([]);
  const solve = (id: string) => setSolved((list) => (list.includes(id) ? list : [...list, id]));
  useEffect(() => { if (solved.length === words.cases.length) learn("mishap"); }, [solved, words.cases.length]);
  return (
    <section id="mishap" aria-labelledby="mishap-title" className="mishap scroll-mt-16 border-t-[3px] border-[var(--ink)] px-5 py-10 sm:px-8 lg:py-12">
      <h2 id="mishap-title" className="f6-big text-[clamp(2.3rem,3.2vw,3.2rem)]">{words.title}</h2>
      <p className="mt-2 max-w-[80ch]">{words.intro}</p>
      <div className="mishap-cases mt-5 grid gap-4 md:grid-cols-2 min-[110rem]:grid-cols-4">
        {words.cases.map((it) => <Trouble key={it.id} it={it} words={words} onSolved={() => solve(it.id)} />)}
      </div>
      <p className="mt-3 text-base">{words.note}</p>
    </section>
  );
}
