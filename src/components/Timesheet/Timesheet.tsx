import { useEffect, useMemo, useState } from "react";
import type { View } from "@/team/director";
import { PAINT } from "@/lib/paint";
import { STAFF } from "@/team/staff";
import { Together } from "./Together";

/** The run above, drawn as it happens. */
export function Timesheet({ view }: { view: View }) {
  const { ui } = view.look;
  const [now, setNow] = useState(0);
  const span = Math.max(30, ...view.bars.map((bar) => bar.to ?? view.time), view.time);
  const live = useMemo(() => ({ at: performance.now(), time: view.time }), [view.time]);
  const running = view.bars.some((bar) => bar.to === null) && !view.striking;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, [running]);
  const time = Math.min(span, live.time + (running ? Math.max(0, now - live.at) / 1000 : 0));

  // An empty sheet tells nobody anything, so it comes with the first job.
  if (!view.bars.length) return null;

  return (
    <section id="timesheet" className="timesheet scroll-mt-16 px-5 py-16 sm:px-8 lg:py-24">
      <h2 className="f6-big max-w-[16ch] text-[clamp(2.8rem,6vw,6rem)]">{ui.sheetTitle}</h2>
      <p className="mt-5 max-w-[50ch] text-xl">{ui.sheetIntro}</p>
      <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">{(Object.keys(PAINT) as (keyof typeof PAINT)[]).map((kind) => <li key={kind} className="flex items-center gap-2"><i className="size-4 border-2 border-[var(--ink)]" style={{ background: PAINT[kind] }} />{ui.kinds[kind]}</li>)}</ul>
      <div className="timesheet-table mt-5 border-[3px] border-[var(--ink)] bg-white">
        {STAFF.map(({ id, name }) => (
          <div key={id} className="timesheet-person grid items-center border-b-2 border-[var(--ink)]/20 last:border-0" style={{ gridTemplateColumns: `${Math.max(5.4, 1.6 + 0.66 * Math.max(...STAFF.map((item) => item.name.length)))}rem 1fr` }}>
            <span className="px-3 font-semibold whitespace-nowrap">{name}</span>
            <div className="timesheet-track relative h-12 border-l-2 border-[var(--ink)]/20">
              {view.bars.filter((bar) => bar.who === id).map((bar) => (
                <span key={`${bar.from}-${bar.label}`} title={bar.label} className="absolute top-2.5 h-7 border-2 border-[var(--ink)]" style={{ left: `${(bar.from / span) * 100}%`, width: `max(5px, ${(((bar.to ?? Math.max(time, bar.from)) - bar.from) / span) * 100}%)`, background: PAINT[bar.kind] }}><span className="sr-only">{ui.kinds[bar.kind]}: {bar.label}</span></span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Together view={view} />
      <p className="mt-6 text-[var(--muted)]">{view.live ? ui.liveNote : ui.scriptNote}</p>
    </section>
  );
}
