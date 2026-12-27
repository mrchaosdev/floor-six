import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Look } from "./looks";
import { lesson } from "./lesson";
import { PAINT } from "./paint";
import { alone, requests, schedule } from "./schedule";

const MOST = 6;

function Count({ label, value, fewer, more, onChange }: { label: string; value: number; fewer: string; more: string; onChange: (value: number) => void }) {
  const button = "grid size-11 place-items-center border-[3px] border-[var(--ink)] bg-white enabled:hover:bg-[var(--cool)] disabled:opacity-40";
  return (
    <div role="group" aria-label={label}>
      <p className="font-semibold">{label}</p>
      <div className="mt-1 flex items-center">
        <button type="button" aria-label={fewer} disabled={value <= 1} onClick={() => onChange(value - 1)} className={button}><Minus size={18} /></button>
        <output className="f6-big w-14 text-center text-4xl">{value}</output>
        <button type="button" aria-label={more} disabled={value >= MOST} onClick={() => onChange(value + 1)} className={button}><Plus size={18} /></button>
      </div>
    </div>
  );
}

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
  const lanes = [words.lanes[0], ...Array.from({ length: workers }, (_, i) => `${words.lanes[1]} ${i + 1}`), words.lanes[2]];
  const bar = (from: number, to: number) => ({ left: `${(from / span) * 100}%`, width: `${((to - from) / span) * 100}%` });
  const block = "absolute inset-y-1 grid place-items-center overflow-hidden border-2 border-[var(--ink)] text-sm font-semibold";
  const lane = "grid grid-cols-[6.6rem_minmax(0,1fr)] items-center border-b-2 border-[var(--ink)]/20 last:border-0";

  return (
    <section id="enough" className="scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-16 sm:px-8 lg:py-24">
      <h2 className="f6-big max-w-[16ch] text-[clamp(2.8rem,6vw,6rem)]">{words.title}</h2>
      <p className="mt-5 max-w-[52ch] text-xl">{words.intro}</p>
      <div role="group" aria-label={words.try} className="mt-7 flex flex-wrap gap-3">
        {words.jobs.map(([name, shape]) => <button key={name} type="button" aria-pressed={shape.join() === parts.join()} onClick={() => setParts(shape)} className={cn("f6-key px-4 py-1.5 text-left", shape.join() !== parts.join() && "plain")}>{name}</button>)}
      </div>

      <div className="mt-10 grid gap-x-14 gap-y-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="grid content-start gap-6">
          <div className="flex flex-wrap gap-x-8 gap-y-5 lg:grid">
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

        <div className="min-w-0">
          <p aria-live="polite" className="max-w-[46ch] text-2xl leading-snug font-semibold">{verdict}{spare > 0 && parts.length > 1 ? ` ${words.idle(spare)}` : ""}</p>
          <div className="mt-6 flex items-baseline justify-between gap-4"><h3 className="font-semibold">{words.one}</h3><span className="f6-big text-3xl whitespace-nowrap">{words.steps(single)}</span></div>
          <div className="mt-1 border-[3px] border-[var(--ink)] bg-white text-[#26283a]">
            <div className={lane}><span className="px-3 text-base font-semibold">{words.lanes[1]}</span><div className="relative h-11 border-l-2 border-[var(--ink)]/20">{parts.map((_, i) => <span key={i} className={cn(block, "text-[var(--on-hot)]")} style={{ ...bar(i * 4, i * 4 + 4), background: PAINT.work }}>{i + 1}</span>)}</div></div>
          </div>
          <div className="mt-6 flex items-baseline justify-between gap-4"><h3 className="font-semibold">{words.team}</h3><span className="f6-big text-3xl whitespace-nowrap">{words.steps(day.total)}</span></div>
          <div className="mt-1 border-[3px] border-[var(--ink)] bg-white text-[#26283a]">
            {lanes.map((name, row) => (
              <div key={name} className={lane}>
                <span className="px-3 text-base leading-tight font-semibold">{name}</span>
                <div className="relative h-11 border-l-2 border-[var(--ink)]/20">
                  {day.slots.filter((slot) => slot.lane === row).map((slot) => <span key={slot.from} title={look.ui.kinds[slot.kind]} className={cn(block, slot.kind === "work" && "text-[var(--on-hot)]")} style={{ ...bar(slot.from, slot.to), background: PAINT[slot.kind] }}>{slot.part === undefined ? "" : slot.part + 1}</span>)}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-5">{words.asks(requests(parts.length))}</p>
          <p className="mt-2 max-w-[62ch] text-base">{words.note}</p>
        </div>
      </div>
    </section>
  );
}
