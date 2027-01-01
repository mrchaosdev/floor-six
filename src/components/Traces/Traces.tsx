import { useState } from "react";
import { Trash2 } from "lucide-react";
import { tracesWords } from "@/content/traces";
import type { Lang } from "@/team/jobs";

/** Takes away all that we keep in this browser. Everything of ours begins with the same word. */
function wipe() {
  for (const place of [localStorage, sessionStorage]) for (const key of Object.keys(place)) if (key.startsWith("floor-six")) place.removeItem(key);
}

/** What is kept, where, who sees it, and how to be rid of it. */
export function Traces({ lang }: { lang: Lang }) {
  const words = tracesWords(lang);
  const [asked, setAsked] = useState(false);
  const [said, setSaid] = useState("");
  const go = () => { try { wipe(); setSaid(words.wiped); setTimeout(() => location.reload(), 1200); } catch { setSaid(words.failed); } setAsked(false); };
  const cell = "block py-0.5 md:table-cell md:border-t-[3px] md:border-[var(--ink)] md:py-3 md:pr-8 md:align-top";
  return (
    <section id="traces" aria-labelledby="traces-title" className="traces scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-white px-5 py-8 sm:px-8 lg:py-10">
      <h2 id="traces-title" className="f6-big text-[clamp(2.1rem,3vw,3rem)]">{words.title}</h2>
      <p className="mt-2 max-w-[80ch]">{words.intro}</p>
      <table className="mt-5 block w-full text-left md:table">
        <thead className="sr-only md:not-sr-only md:table-header-group"><tr>{[words.what, words.where, words.who].map((name) => <th key={name} scope="col" className="pb-2 font-semibold">{name}</th>)}</tr></thead>
        <tbody className="block md:table-row-group">
          {words.rows.map(([what, where, who]) => (
            <tr key={what} className="block border-t-[3px] border-[var(--ink)] py-3 md:table-row md:border-0">
              <th scope="row" className={`${cell} font-semibold md:w-[24%]`}>{what}</th>
              <td className={cell}>{where}</td>
              <td className={cell}><span aria-hidden className="font-semibold md:hidden">{words.who}: </span>{who}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="traces-wipe mt-5 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2">
        {asked ? <><b role="alert" className="font-semibold">{words.sure}</b><button type="button" autoFocus onClick={() => setAsked(false)} className="f6-key min-h-11 px-5 py-1.5 text-lg">{words.no}</button><button type="button" onClick={go} className="f6-key plain min-h-11 px-5 py-1.5 text-lg">{words.yes}</button></>
          : <button type="button" onClick={() => { setSaid(""); setAsked(true); }} className="f6-key plain flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg"><Trash2 aria-hidden size={19} />{words.wipe}</button>}
        <p role="status" className="max-w-[70ch] text-base">{said || words.wipeWhat}</p>
      </div>
    </section>
  );
}
