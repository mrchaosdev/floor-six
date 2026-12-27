import { ArrowUp } from "lucide-react";
import type { FormEvent } from "react";
import { cn } from "@/lib/cn";

/** Where you type to the lead. `big` is the first question of all: the button has words and stands under the field. */
export function Field({ value, onChange, onSend, label, hint, send, big }: { value: string; onChange: (text: string) => void; onSend: () => void; label: string; hint?: string; send: string; big?: boolean }) {
  return (
    <form onSubmit={(event: FormEvent) => { event.preventDefault(); onSend(); }} className={cn("field", "flex min-w-0", big ? "flex-col gap-2" : "items-stretch")}>
      <input id="f6-ask" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} autoComplete="off" maxLength={600} placeholder={hint ?? label}
        className={cn("min-w-0 flex-1 border-[3px] border-[var(--ink)] bg-[var(--soft)] px-3 text-[16px] text-[var(--t0)] placeholder:text-[var(--t3)]", big ? "h-[3.25rem] flex-none" : "h-11 border-r-0")} />
      {big
        ? <button type="submit" className="f6-key mb-1 min-h-[3.25rem] text-xl">{send}</button>
        : <button type="submit" aria-label={send} title={send} className="grid w-12 shrink-0 place-items-center border-[3px] border-[var(--ink)] bg-[var(--soft)] text-[var(--t0)] hover:bg-[var(--cool)]"><ArrowUp size={22} strokeWidth={3} /></button>}
    </form>
  );
}
