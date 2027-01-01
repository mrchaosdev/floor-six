import { useEffect, useRef, useState } from "react";
import { Words } from "../Word";
import { cn } from "@/lib/cn";
import type { Look } from "@/content/looks";
import { lesson } from "@/content/lesson";
import { PAINT } from "@/lib/paint";
import { learn } from "@/team/progress";
import { alone, requests, schedule } from "@/team/schedule";
import { Count } from "./Count";

/** Lets you find out for yourself when a team is worth it. */
export function Enough({ look }: { look: Look }) {
  const words = lesson(look.lang).enough;
  const [parts, setParts] = useState<boolean[]>(words.jobs[1][1]);
  const [workers, setWorkers] = useState(3);
  const day = schedule(parts.map((waits, i) => (waits && i ? [i - 1] : [])), workers);
  const single = alone(parts.length);
  const span = Math.max(day.total, single);
  const saved = single - day.total;
  const chained = parts.length > 1 && parts.slice(1).every(Boolean);
  const verdict = parts.length === 1 ? words.single : chained ? words.chain : saved > 0 ? words.faster(saved) : words.slower;
  const spare = workers - day.used;
  // Whoever has seen a team win and a team lose knows what this is about.
  const seen = useRef(new Set<boolean>());
  useEffect(() => { seen.current.add(saved > 0); if (seen.current.size === 2) learn("enough"); }, [saved]);
  const lanes = [words.lanes[0], ...Array.from({ length: workers }, (_, i) => `${words.lanes[1]} ${i + 1}`), words.lanes[2]];
  const bar = (from: number, to: number) => ({ left: `${(from / span) * 100}%`, width: `${((to - from) / span) * 100}%` });
  const block = "absolute inset-y-1 grid place-items-center overflow-hidden border-2 border-[var(--ink)] text-sm font-semibold";
  const lane = "grid grid-cols-[6.6rem_minmax(0,1fr)] items-center border-b-2 border-[var(--ink)]/20 last:border-0";

  return (
    <section id="enough" className="enough scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-10 sm:px-8 lg:py-12">
      <div className="enough-head flex flex-col gap-x-10 gap-y-4 min-[100rem]:flex-row min-[100rem]:items-end min-[100rem]:justify-between">
      <div className="enough-intro">
      <h2 className="f6-big text-[clamp(2.3rem,3.2vw,3.2rem)]">{words.title}</h2>
      <p className="mt-2 max-w-[60ch]"><Words lang={look.lang}>{words.intro}</Words></p>
      <p className="mt-1 max-w-[60ch] font-semibold">{words.find}</p>
      </div>
      <div role="group" aria-label={words.try} className="enough-jobs flex flex-wrap gap-3 min-[100rem]:shrink-0">
        {words.jobs.map(([name, shape]) => <button key={name} type="button" aria-pressed={shape.join() === parts.join()} onClick={() => setParts(shape)} className={cn("f6-key px-4 py-1.5 text-left", shape.join() !== parts.join() && "plain")}>{name}</button>)}
      </div>
      </div>

      <div className="enough-body mt-6 grid gap-x-12 gap-y-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="enough-settings grid content-start gap-4">
          <div className="enough-counts flex flex-wrap gap-x-8 gap-y-5 lg:grid">
            <Count label={words.parts} value={parts.length} fewer={words.fewer} more={words.more} onChange={(n) => setParts(n < parts.length ? parts.slice(0, n) : [...parts, false])} />
            <Count label={words.workers} value={workers} fewer={words.fewer} more={words.more} onChange={setWorkers} />
          </div>
          {parts.length > 1 ? (
            <ul className="border-t-2 border-[var(--ink)]">
              {parts.slice(1).map((needs, i) => (
                <li key={i} className="border-b-2 border-[var(--ink)]/30">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input type="checkbox" checked={needs} onChange={() => setParts(parts.map((value, at) => (at === i + 1 ? !value : value)))} className="size-5 shrink-0 accent-[var(--ink)]" />
                    <span><b className="font-semibold">{words.part} {i + 2}</b> {needs ? words.needs(i + 1) : words.free}</span>
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="enough-result min-w-0">
          <p aria-live="polite" className="text-xl leading-snug font-semibold">{verdict}{spare > 0 && parts.length > 1 ? ` ${words.idle(spare)}` : ""}</p>
          <div className="enough-one-title mt-3 flex items-baseline justify-between gap-4"><h3 className="font-semibold">{words.one}</h3><span className="f6-big text-2xl whitespace-nowrap">{words.steps(single)}</span></div>
          <div className="enough-one mt-1 border-[3px] border-[var(--ink)] bg-white text-[var(--ink)]">
            <div className={cn("enough-one-lane", lane)}><span className="px-3 text-base font-semibold">{words.lanes[1]}</span><div className="enough-one-track relative h-9 border-l-2 border-[var(--ink)]/20">{parts.map((_, i) => <span key={i} className={cn(block, "text-[var(--on-hot)]")} style={{ ...bar(i * 4, i * 4 + 4), background: PAINT.work }}>{i + 1}</span>)}</div></div>
          </div>
          <div className="enough-team-title mt-3 flex items-baseline justify-between gap-4"><h3 className="font-semibold">{words.team}</h3><span className="f6-big text-2xl whitespace-nowrap">{words.steps(day.total)}</span></div>
          <div className="enough-team mt-1 border-[3px] border-[var(--ink)] bg-white text-[var(--ink)]">
            {lanes.map((name, row) => (
              <div key={name} className={cn("enough-team-lane", lane)}>
                <span className="px-3 text-base leading-tight font-semibold">{name}</span>
                <div className="enough-team-track relative h-9 border-l-2 border-[var(--ink)]/20">
                  {day.slots.filter((slot) => slot.lane === row).map((slot) => <span key={slot.from} title={look.ui.kinds[slot.kind]} className={cn(block, slot.kind === "work" && "text-[var(--on-hot)]")} style={{ ...bar(slot.from, slot.to), background: PAINT[slot.kind] }}>{slot.part === undefined ? "" : slot.part + 1}</span>)}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-base">{words.asks(requests(parts.length))}</p>
          <p className="mt-1 text-base">{words.note}</p>
        </div>
      </div>
    </section>
  );
}
