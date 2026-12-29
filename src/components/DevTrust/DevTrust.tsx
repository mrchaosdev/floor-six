import { Check, Hand, Ban } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DevWords } from "@/content/dev";
import type { Trust } from "@/dev/wire";
import { DevHint } from "../DevHint";

const LEVELS: Trust[] = ["askAll", "askSome", "inFolder"];

/** How much the team may do without asking, and what that means for each kind of thing. */
export function DevTrust({ value, words, name, short, onChange }: { value: Trust; words: DevWords; /** Two of these may be on the screen at once. */ name: string; /** Only when it asks. The rest is behind the question mark. */ short?: boolean; onChange: (trust: Trust) => void }) {
  const { trust: say } = words;
  const { alone, asks } = say.levels[value];
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1 flex items-center gap-1 text-[12px] text-[var(--dim)]">{say.title}<DevHint about="trust" words={words} /></legend>
      <div role="radiogroup" aria-label={say.title} className="dev-trust grid grid-cols-3 border border-[var(--t2)]">
        {LEVELS.map((id) => <label key={id} className={cn("grid min-h-7 cursor-pointer place-items-center px-1 py-1 text-center leading-tight has-focus-visible:outline-2 has-focus-visible:outline-[var(--sun)] pointer-coarse:min-h-11", value === id ? "bg-[var(--t2)] font-semibold text-white shadow-[inset_0_-2px_0_var(--sun)]" : "hover:bg-[var(--t5)] hover:text-white")}><input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />{say.levels[id].name}</label>)}
      </div>
      {short ? <p title={`${say.alone}: ${alone}\n${say.never}: ${say.neverText}`} className="flex gap-1.5 text-[12px] leading-[1.4]"><Hand size={12} aria-hidden className="mt-0.5 flex-none text-[var(--sun)]" />{say.asks}: {asks.charAt(0).toLowerCase() + asks.slice(1)}</p> : <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[12px] leading-[1.4] [&_dt]:mt-0.5">
        <dt title={say.alone}><Check size={12} aria-label={say.alone} className="text-[var(--green)]" /></dt><dd>{alone}</dd>
        <dt title={say.asks}><Hand size={12} aria-label={say.asks} className="text-[var(--sun)]" /></dt><dd>{asks}</dd>
        <dt title={say.never}><Ban size={12} aria-label={say.never} className="text-[var(--red)]" /></dt><dd>{say.neverText}</dd>
      </dl>}
    </fieldset>
  );
}
