import { Suspense, lazy, useState } from "react";
import { Copy } from "lucide-react";
import { help } from "@/content/help";
import type { Look } from "@/content/looks";

// It brings the checks for everything that is kept, and most people never need them.
const Traces = lazy(() => import("../Traces").then((all) => ({ default: all.Traces })));
const Backup = lazy(() => import("../Backup").then((all) => ({ default: all.Backup })));

/** What people ask, the words they stumble over and how to run it at home. There is room, so nothing is folded away. */
export function Help({ look }: { look: Look }) {
  const { ui, lang } = look;
  const words = help(lang);
  const [copied, setCopied] = useState("");
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); setCopied(words.copied); } catch { setCopied(words.copyFailed); } };
  const title = "f6-big text-[clamp(2.1rem,3vw,3rem)]";
  return (
    <>
      <section id="questions" className="help px-5 py-6 sm:px-8 lg:py-8">
        <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{ui.askedTitle}</h1>
        <dl className="mt-5 grid gap-4 md:grid-cols-2 min-[90rem]:grid-cols-3">
          {ui.asked.map(([question, answer]) => (
            <div key={question} className="help-question border-[3px] border-[var(--ink)] bg-white p-5">
              <dt className="f6-big text-[1.7rem]">{question}</dt>
              <dd className="mt-2.5">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="help-words border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-8 sm:px-8 lg:py-10">
        <h2 className={title}>{words.words}</h2>
        <p className="mt-2 max-w-[80ch]">{words.wordsIntro}</p>
        <dl className="mt-5 grid gap-x-12 md:grid-cols-2 min-[90rem]:grid-cols-3">
          {words.list.map(([word, meaning]) => (
            <div key={word} className="help-word grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-x-4 border-t-[3px] border-[var(--ink)] py-4">
              <dt className="f6-big text-3xl">{word}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Suspense><Traces lang={lang} /><Backup key={lang} lang={lang} /></Suspense>
      <section className="help-own border-t-[3px] border-[var(--ink)] bg-[var(--cool)] px-5 py-8 sm:px-8 lg:py-10">
        <h2 className={title}>{words.own}</h2>
        <p className="mt-2 max-w-[80ch]">{words.ownIntro}</p>
        <ol className="mt-5 grid gap-4 md:grid-cols-2 min-[90rem]:grid-cols-4">
          {words.steps.map(([what, command], i) => (
            <li key={what} className="flex flex-col border-[3px] border-[var(--ink)] bg-white p-4">
              <span className="flex items-baseline gap-3"><b className="f6-big text-4xl">{i + 1}</b>{what}</span>
              {command ? (
                <span className="mt-auto flex items-center gap-2 pt-3">
                  <code className="min-w-0 flex-1 bg-[var(--t0)] p-2.5 font-[M_PLUS_1_Code] text-[15px] leading-snug text-white [overflow-wrap:anywhere]">{command}</code>
                  <button type="button" aria-label={`${words.copy}: ${command}`} title={words.copy} onClick={() => void copy(command)} className="grid size-11 shrink-0 place-items-center border-2 border-[var(--ink)] hover:bg-[var(--ink)] hover:text-white"><Copy size={18} /></button>
                </span>
              ) : null}
            </li>
          ))}
        </ol>
        <p role="status" className="mt-3 min-h-7 font-semibold">{copied}</p>
      </section>
    </>
  );
}
