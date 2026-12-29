import { useEffect, useState } from "react";
import { useDesk } from "@/dev/desk";
import type { Pace } from "@/dev/wire";

const MANY = [1, 2, 3, 4, 5, 6];

/** How many work at the same time. The server keeps it, and whoever is at work already goes on. */
export function DevPace() {
  const { words: { settings: say }, link, tell } = useDesk();
  const [now, setNow] = useState<Pace | null>(null);
  useEffect(() => {
    let here = true;
    link.call<Pace>("GET", "/pace").then((pace) => { if (here) setNow(pace); }, () => {});
    return () => { here = false; };
  }, [link]);
  const keep = async (change: Partial<Pace>) => {
    if (!now) return;
    const next = { ...now, ...change };
    setNow(next);
    try { await link.call<void>("PUT", "/pace", next); } catch (error) { setNow(now); tell(error); }
  };
  return (
    <div className="dev-pace flex flex-wrap gap-x-6 gap-y-2">
      {(["agents", "jobs"] as const).map((id) => <label key={id} className="flex items-center gap-2"><select value={now?.[id] ?? 3} disabled={!now} onChange={(event) => void keep({ [id]: Number(event.target.value) })} className="field">{MANY.map((n) => <option key={n}>{n}</option>)}</select>{say.pace[id]}</label>)}
    </div>
  );
}
