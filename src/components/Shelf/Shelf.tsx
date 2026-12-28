import { useEffect, useState } from "react";
import { Check, Link, Save, X } from "lucide-react";
import { shelf } from "@/content/shelf";
import type { Lang } from "@/team/jobs";

/** What you kept under a name of your own: press one to use it, or keep what is on the page now. */
export function Shelf({ lang, what, items, now, most, room, suggested = "", disabled, link, onKeep, onPick, onDrop }: { lang: Lang; what: "team" | "plan"; items: string[]; /** The one that is on the page. */ now?: string; most: number; /** How many fit. */ room: number; suggested?: string; disabled?: boolean; /** Makes a link to what is on the page. */ link?: (name: string) => string; /** False when it could not be kept. */ onKeep: (name: string) => boolean; onPick: (name: string) => void; onDrop: (name: string) => void }) {
  const words = shelf(lang);
  const [typed, setTyped] = useState("");
  const [said, setSaid] = useState<"" | "kept" | "copied" | "full" | "refused">("");
  const [byHand, setByHand] = useState("");
  /** A name nobody typed never takes the place of something you kept. */
  const free = (wanted: string) => { for (let n = 1; ; n++) { const end = n > 1 ? ` (${n})` : ""; const name = wanted && `${wanted.slice(0, most - end.length).trim()}${end}`; if (!items.includes(name)) return name; } };
  const name = typed.trim() || now || free(suggested.trim());
  useEffect(() => { if (!said) return; const timer = setTimeout(() => setSaid(""), 5000); return () => clearTimeout(timer); }, [said]);
  const send = async () => {
    const url = link!(name || words.team);
    setByHand("");
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      try { return await navigator.share({ title: name, url }); } catch (error) { if ((error as Error).name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setSaid("copied"); } catch { setByHand(url); }
  };
  return (
    <section aria-label={words[what]} className="shelf text-[var(--ink)]">
      <form onSubmit={(event) => { event.preventDefault(); if (!name || disabled) return; if (items.length >= room && !items.includes(name)) return setSaid("full"); if (!onKeep(name)) return setSaid("refused"); setTyped(""); setSaid("kept"); }} className="shelf-keep flex flex-wrap items-center gap-2">
        <label className="min-w-0 flex-1 basis-36 lg:max-w-[20rem]"><span className="sr-only">{words.name}</span><input value={typed} maxLength={most} placeholder={name || words.name} onChange={(event) => setTyped(event.target.value)} className="block min-h-11 w-full min-w-0 border-[3px] border-[var(--ink)] bg-white px-3 placeholder:text-[#5d6078]" /></label>
        <button type="submit" disabled={disabled || !name} className="flex min-h-11 items-center gap-2 border-[3px] border-[var(--ink)] bg-white px-3 font-semibold enabled:hover:bg-[var(--soft)] disabled:opacity-50">{said === "kept" ? <Check aria-hidden size={18} /> : <Save aria-hidden size={18} />}{what === "team" ? words.keepTeam : words.keepPlan}</button>
        {link ? <button type="button" onClick={() => void send()} className="flex min-h-11 items-center gap-2 px-1 font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{said === "copied" ? <Check aria-hidden size={18} /> : <Link aria-hidden size={18} />}{words.send}</button> : null}
      </form>
      {items.length ? (
        <ul aria-label={words[what]} className="mt-2 flex flex-wrap items-center gap-1.5">
          <li aria-hidden className="mr-1 font-semibold">{words[what]}:</li>
          {items.map((item) => (
            <li key={item} className="flex max-w-full border-2 border-[var(--ink)] bg-white">
              <button type="button" aria-pressed={item === now} onClick={() => onPick(item)} className="min-h-11 min-w-0 truncate px-3 leading-tight hover:bg-[var(--soft)] aria-pressed:bg-[var(--ink)] aria-pressed:text-white lg:min-h-9">{item}</button>
              <button type="button" aria-label={words.drop(item)} title={words.drop(item)} onClick={() => onDrop(item)} className="grid w-11 shrink-0 place-items-center border-l-2 border-[var(--ink)] hover:bg-[var(--ink)] hover:text-white lg:w-9"><X aria-hidden size={17} /></button>
            </li>
          ))}
        </ul>
      ) : null}
      <p role="status" className={said ? "mt-1.5" : "sr-only"}>{said === "kept" ? words.kept : said === "copied" ? words.copied : said === "full" ? words.full(room) : said === "refused" ? words.refused : ""}</p>
      {byHand ? <label className="mt-1.5 block font-semibold"><span role="alert">{words.byHand}</span><input readOnly value={byHand} onFocus={(event) => event.target.select()} className="mt-1 block w-full border-2 border-[var(--ink)] bg-white px-2.5 py-2 font-normal" /></label> : null}
    </section>
  );
}
