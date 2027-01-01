import { ArrowUpRight } from "lucide-react";
import { KEYS_CHECKED, KEY_WAYS, keyWords } from "@/content/keys";
import type { Lang } from "@/team/jobs";
import { makerName, type Maker } from "@/team/staff";

/** The way to a key of one maker, next to the field it goes into. */
export function KeyWay({ maker, lang, none }: { maker: Maker; lang: Lang; none: boolean }) {
  const way = KEY_WAYS[maker];
  const words = keyWords(lang);
  if (!way) return null;
  const name = makerName(maker, lang);
  const site = new URL(way.source).host;
  const go = (to: string, text: string) => (
    <a href={to} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{text}<ArrowUpRight aria-hidden className="size-4 shrink-0" /><span className="sr-only"> ({words.away})</span></a>
  );
  return (
    <section aria-labelledby={`f6-way-${maker}`} className="key-way content-start">
      <h3 id={`f6-way-${maker}`} className="f6-big text-xl">{words.title}</h3>
      <ol className="mt-2 grid list-decimal gap-1.5 pl-5">
        {way.limit ? <li>{go(way.limit, `${words.moneyPage} ${name}`)}. {way.money[lang]}</li> : null}
        <li>{go(way.key, `${words.open} ${name}`)}. {way.press[lang]}{way.limit ? "" : ` ${way.money[lang]}`}</li>
        <li>{none ? words.nowhere : `${words.paste} ${maker === "glm" ? words.glm : words.free}`}</li>
      </ol>
      <p className="mt-2 text-[15px]">{words.checked} <a href={way.source} target="_blank" rel="noreferrer" className="underline underline-offset-2">{site}</a> {words.on} {KEYS_CHECKED[lang]}.</p>
    </section>
  );
}
