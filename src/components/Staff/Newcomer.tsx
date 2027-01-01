import { useEffect, useRef, useState, type FormEvent } from "react";
import { cn } from "@/lib/cn";
import { newcomer } from "@/content/newcomer";
import type { Director, View } from "@/team/director";
import { FIGURES, NAME_LENGTH, OWN_TEXT, isTaken, readOwn, type Kind, type Own } from "@/team/staff";
import { Figure } from "../Portrait";

const field = "mt-1 block w-full border-2 border-[var(--ink)] bg-white px-2.5 py-1.5 font-normal text-[var(--ink)] placeholder:text-[#5d6078]";

/** Somebody new for the team, or other work for somebody you added. */
export function Newcomer({ director, view, old, onClose }: { director: Director; view: View; old?: Own; onClose: () => void }) {
  const { lang } = view.look;
  const words = newcomer(lang);
  const [own, setOwn] = useState<Omit<Own, "id">>(() => old ?? { name: "", kind: "make", body: "", never: "", row: FIGURES[4] });
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  const set = (next: Partial<Own>) => setOwn({ ...own, ...next });
  const taken = own.name.trim() !== "" && isTaken(own.name, old?.id);
  const ready = !taken && readOwn({ ...own, id: old?.id ?? "own1" }) !== null;
  const save = (event: FormEvent) => { event.preventDefault(); if (ready && director.put(own, old?.id)) onClose(); };
  return (
    <form onSubmit={save} aria-label={old ? words.change : words.add} onKeyDown={(event) => { if (event.key === "Escape") onClose(); }} className="newcomer flex flex-1 flex-col gap-2.5 text-base font-semibold">
      {old ? null : (
        <div role="group" aria-label={words.ready} className="newcomer-ready">
          <p>{words.ready}</p>
          <div className="newcomer-people mt-1 flex flex-wrap gap-1.5">{words.people.map((one) => <button key={one.name} type="button" aria-pressed={own.body === one.body} onClick={() => setOwn(one)} className="min-h-11 border-2 border-[var(--ink)] px-3 hover:bg-[var(--cool)] aria-pressed:bg-[var(--ink)] aria-pressed:text-white md:min-h-9">{one.name}</button>)}</div>
        </div>
      )}
      <div className="newcomer-who grid grid-cols-2 gap-3">
        <label>{words.name}<input ref={first} value={own.name} maxLength={NAME_LENGTH} spellCheck={false} autoComplete="off" aria-invalid={taken || undefined} aria-describedby={taken ? "newcomer-taken" : undefined} onChange={(event) => set({ name: event.target.value })} className={field} /></label>
        <label>{words.kind}<select value={own.kind} onChange={(event) => set({ kind: event.target.value as Kind })} className={cn(field, "cursor-pointer")}>{(Object.keys(words.kinds) as Kind[]).map((kind) => <option key={kind} value={kind}>{words.kinds[kind]}</option>)}</select></label>
      </div>
      {taken ? <p id="newcomer-taken" role="alert" className="font-normal">{words.taken}</p> : null}
      <label>{words.body}<textarea value={own.body} rows={2} maxLength={OWN_TEXT.body} placeholder={words.bodyHint} onChange={(event) => set({ body: event.target.value })} className={cn(field, "resize-none leading-snug")} /></label>
      <label>{words.never}<input value={own.never} maxLength={OWN_TEXT.never} placeholder={words.neverHint} onChange={(event) => set({ never: event.target.value })} className={field} /></label>
      <div role="radiogroup" aria-label={words.figure} className="newcomer-figures flex flex-wrap gap-1.5">
        {FIGURES.map((row, i) => (
          <label key={row} className="cursor-pointer border-2 border-transparent p-0.5 hover:border-[var(--ink)]/40 has-checked:border-[var(--ink)] has-checked:bg-[var(--cool)] has-focus-visible:outline-3">
            <input type="radio" name="newcomer-figure" aria-label={words.figures(i + 1)} checked={own.row === row} onChange={() => set({ row })} className="sr-only" />
            <Figure row={row} size={2.5} />
          </label>
        ))}
      </div>
      <div className="newcomer-buttons mt-auto flex flex-wrap gap-3 pb-1">
        <button type="submit" disabled={!ready} className="f6-key px-4 py-1.5 disabled:opacity-50">{old ? words.change : words.save}</button>
        <button type="button" onClick={onClose} className="f6-key plain px-4 py-1.5">{words.cancel}</button>
      </div>
    </form>
  );
}
