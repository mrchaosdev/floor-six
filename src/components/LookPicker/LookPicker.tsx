import type { Director } from "@/team/director";
import { LOOKS, OFFICE_VI, chooseLook, type Look, type LookName } from "@/content/looks";

/** The office, the yard or the night, and the language of the office. */
export function LookPicker({ director, look }: { director: Director; look: Look }) {
  const choose = (next: LookName) => { chooseLook(next); director.setLook(next); };
  return (
    <div className="look-picker flex w-fit gap-3 max-[22rem]:gap-0">
    <div role="group" aria-label="Look" className="look-picker-looks flex w-fit border-[3px] border-[var(--ink)] bg-white font-semibold whitespace-nowrap">
      {Object.values(LOOKS).map((item) => <button key={item.id} type="button" aria-pressed={look.id === item.id} onClick={() => { if (item.id !== look.id) choose(item.id === "office" && look.lang === "vi" ? OFFICE_VI : item); }} className="px-3 py-1 max-[22rem]:px-2.5 hover:bg-[var(--cool)] aria-pressed:bg-[var(--ink)] aria-pressed:text-white">{item.id === "office" && look.lang === "vi" ? OFFICE_VI.name : item.name}</button>)}
    </div>
    {look.id === "office" ? <button type="button" lang={look.lang === "vi" ? "en" : "vi"} onClick={() => choose(look.lang === "vi" ? LOOKS.office : OFFICE_VI)} className="px-1 font-semibold underline decoration-[3px] underline-offset-4 hover:no-underline">{look.lang === "vi" ? "EN" : "VI"}<span className="sr-only">, {look.lang === "vi" ? "English" : "Tiếng Việt"}</span></button> : null}
    </div>
  );
}
