import { ArrowUp } from "lucide-react";
import type { FormEvent } from "react";
import type { Lang } from "@/team/jobs";
import { cn } from "@/lib/cn";
import { Mic } from "../Mic";

/** The longest thing you can say to the lead. */
const MOST = 600;

/** Where you type to the lead. `big` is the first question of all: the button has words and stands under the field. */
export function Field({ lang, value, onChange, onSend, label, hint, send, big }: { lang: Lang; value: string; onChange: (text: string) => void; onSend: () => void; label: string; hint?: string; send: string; big?: boolean }) {
  const mic = <Mic lang={lang} value={value} onChange={(text) => onChange(text.slice(0, MOST))} below={big} size={big ? 24 : 20} note="border-[3px] border-[var(--ink)] bg-[var(--soft)] text-[var(--t0)]"
    className={cn("grid w-12 place-items-center border-[3px] border-[var(--ink)] bg-[var(--soft)] text-[var(--t0)] hover:bg-[var(--cool)]", big ? "border-l-0" : "border-r-0")} />;
  return (
    <form onSubmit={(event: FormEvent) => { event.preventDefault(); onSend(); }} className={cn("field", "flex min-w-0", big ? "flex-col gap-2" : "items-stretch")}>
      <div className={cn("field-line flex min-w-0", !big && "flex-1")}>
      <input id="f6-ask" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} autoComplete="off" maxLength={MOST} placeholder={hint ?? label}
        className={cn("min-w-0 border-[3px] border-[var(--ink)] bg-[var(--soft)] px-3 text-[16px] text-[var(--t0)] placeholder:text-[var(--t3)]", big ? "h-[3.25rem] flex-1" : "h-11 flex-1 border-r-0")} />
      {mic}
      </div>
      {big
        ? <button type="submit" className="f6-key mb-1 min-h-[3.25rem] text-xl">{send}</button>
        : <button type="submit" aria-label={send} title={send} className="grid w-12 shrink-0 place-items-center border-[3px] border-[var(--ink)] bg-[var(--soft)] text-[var(--t0)] hover:bg-[var(--cool)]"><ArrowUp size={22} strokeWidth={3} /></button>}
    </form>
  );
}
