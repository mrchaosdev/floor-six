import { useEffect, useState } from "react";
import { money, useDesk } from "@/dev/desk";
import type { DayLimit, PutLimit } from "@/dev/wire";

/** The most that all jobs of the last 24 hours may cost together. The server keeps it, and an empty field takes it away. */
export function DevLimit() {
  const { words, link, lang, say: speak } = useDesk();
  const { settings: say } = words;
  const [now, setNow] = useState<DayLimit | null>(null);
  const [text, setText] = useState("");
  useEffect(() => {
    let here = true;
    link.call<DayLimit>("GET", "/limit").then((limit) => { if (here) { setNow(limit); setText(limit.usd === null ? "" : String(limit.usd)); } }, () => {});
    return () => { here = false; };
  }, [link]);
  const typed = text.trim() === "" ? null : Number(text);
  const wrong = typed !== null && !(typed > 0);
  const keep = async () => {
    if (!now || wrong || typed === now.usd) return;
    try { await link.call<void>("PUT", "/limit", { usd: typed } satisfies PutLimit); setNow({ ...now, usd: typed }); } catch { speak(say.dayFailed); }
  };
  return (
    <form noValidate className="dev-limit flex flex-wrap items-center gap-x-3 gap-y-1" onSubmit={(event) => { event.preventDefault(); void keep(); }}>
      <span className="flex items-center gap-1">$<input type="number" min={0} step="any" value={text} disabled={!now} aria-label={say.names.day} aria-invalid={wrong} placeholder={say.noLimit} onChange={(event) => setText(event.target.value)} onBlur={() => void keep()} className="field w-32 text-right" /></span>
      {now ? <span className="text-[var(--dim)]">{say.spent(money(now.spend.usd, lang))}</span> : null}
    </form>
  );
}
