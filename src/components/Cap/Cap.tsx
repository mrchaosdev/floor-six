import { useId, useState } from "react";
import { capWords } from "@/content/cap";
import { amountOf } from "@/team/cap";
import type { Director, View } from "@/team/director";

/** How much one job may cost before everybody waits for another yes. */
export function Cap({ director, view }: { director: Director; view: View }) {
  const { cap, look: { lang } } = view;
  const words = capWords(lang);
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const shown = (amount: number) => amount.toLocaleString(lang === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 4, useGrouping: false });
  const wrong = typed !== null && amountOf(typed) === null;
  return (
    <div className="cap flex flex-wrap items-center gap-x-5 gap-y-1">
      <div className="cap-amount flex items-center gap-1.5">
        <label htmlFor={id} className="font-semibold">{words.stop}</label>
        <input id={id} aria-label={words.label} aria-invalid={wrong} aria-describedby={wrong ? `${id}-wrong` : undefined} inputMode="decimal" autoComplete="off" disabled={cap === null} value={cap === null ? "" : typed ?? shown(cap)}
          onChange={(event) => { setTyped(event.target.value); const amount = amountOf(event.target.value); if (amount !== null) director.setCap(amount); }} onBlur={() => setTyped(null)}
          className="h-11 w-20 border-2 border-[var(--ink)] bg-white px-2 text-[16px] text-[var(--ink)] tabular-nums disabled:opacity-50" />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2"><input type="checkbox" checked={cap === null} onChange={(event) => { setTyped(null); director.setCap(event.target.checked ? null : 1); }} className="size-5 accent-[var(--ink)]" />{words.none}</label>
      {wrong ? <p id={`${id}-wrong`} role="alert" className="basis-full font-semibold">{words.wrong}</p> : null}
    </div>
  );
}
