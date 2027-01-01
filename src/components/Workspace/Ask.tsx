import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Briefcase, Cake, CalendarDays, Croissant, Globe, GraduationCap, History, Laptop, Megaphone, Mountain, PartyPopper, Play, Rocket, TrendingDown, Truck, Wallet, type LucideIcon } from "lucide-react";
import type { Director, View } from "@/team/director";
import { to } from "@/lib/address";
import { jobPlace } from "@/content/job-addresses";
import { LOOKS, chooseLook } from "@/content/looks";
import { workspace } from "@/content/workspace";
import { type Server, liveCrew } from "@/team/live";
import type { LibraryKind } from "@/team/library/match";
import { person } from "@/team/staff";
import type { Kept } from "@/team/kept";
import { useLater } from "@/lib/later";
import { EXAMPLES, WORDS } from "./desk";
import { Field } from "./Field";
import { Files } from "../Files";

/** A sign for each job to try, in the order the look lists them. */
const SIGNS: Record<View["look"]["id"], LucideIcon[]> = { office: [Croissant, TrendingDown, Truck], farm: [PartyPopper], night: [Rocket] };

/** Those that are there from the start. The rest comes with the examples. */
export const KINDS: Partial<Record<LibraryKind, LucideIcon>> = { party: Cake, move: Truck, trip: Mountain, study: GraduationCap, cv: Briefcase, buy: Laptop, social: Megaphone, event: CalendarDays, budget: Wallet, website: Globe };

const WHO = "floor-six:who";
/** Who you said you were last time. */
function loadWho(): number | null {
  try { const kept = localStorage.getItem(WHO); return kept && /^[0-5]$/.test(kept) ? Number(kept) : null; } catch { return null; }
}

/** Before a job there is one question, a few jobs to try and nothing else. `note` is what the lead said last, when that was to you. */
export function Ask({ director, view, server, typed, onType, onSend, note, open, onOpen, onDrop, full, past, onPast, back }: { /** What the lead says about your request, instead of everything else here. */ back: ReactNode; full: boolean; /** How many jobs you did before. */ past: number; onPast: () => void; director: Director; view: View; server: Server | null | undefined; typed: string; onType: (text: string) => void; onSend: (text: string) => void; note: string; open: Kept | null; onOpen: () => void; onDrop: () => void }) {
  const { look } = view;
  const words = workspace(look);
  const hard = useLater(WORDS, true);
  const kinds = useLater(EXAMPLES, true);
  const [who, setWho] = useState(loadWho);
  const me = who === null ? undefined : kinds?.ROLES[who];
  const mine = me && kinds?.roles(look.lang)[me];
  const picked = mine?.jobs;
  const pick = (next: number | null) => { setWho(next); try { if (next === null) localStorage.removeItem(WHO); else localStorage.setItem(WHO, String(next)); } catch { /* private window */ } };
  const tries: (readonly [string, LucideIcon])[] = picked?.map(([kind, ask]) => [ask, KINDS[kind] ?? kinds!.MORE[kind] ?? Rocket] as const) ?? [...look.jobs.map((ask, i) => [ask, SIGNS[look.id][i] ?? Rocket] as const), ...words.ideas.map((ask, i) => [ask, KINDS[words.ideaKinds[i]] ?? Rocket] as const)];
  const free = view.live ? words.liveCosts : words.demoFree;
  const lead = person("lead").name;
  // A question from the lead is the thing to answer now, so the jobs to try step aside.
  const asked = /[?？]/.test(note);
  if (back) return <div className="ask-back min-w-0 shrink-0 bg-[var(--soft)] px-4 py-4 text-[var(--t0)] lg:flex-1 lg:overflow-y-auto xl:px-8 xl:py-6">{back}</div>;
  return (
    <div className={cn("ask", "flex min-w-0 shrink-0 flex-col gap-2 bg-[var(--soft)] px-4 py-3 text-[var(--t0)] md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-8 lg:flex lg:flex-1 lg:gap-4 lg:overflow-y-auto xl:px-8 xl:py-6", full && "lg:justify-center")}>
      <div className="ask-question flex min-w-0 flex-col gap-2">
      {open && !asked ? (
        <section aria-label={words.open} className="ask-open border-[3px] border-[var(--ink)] bg-white p-2.5 leading-snug">
          <h2 className="font-semibold">{words.open}</h2>
          <p className="[overflow-wrap:anywhere]">{open.job.ask.split("\n", 1)[0]}</p>
          <p className="text-base">{open.asked ? words.openAsked : words.openDone(Object.keys(open.done).length, open.job.tasks.length)}</p>
          {open.real && !server?.live ? <p className="mt-1 text-base font-semibold"><a href={to("connect")} className="underline decoration-2 underline-offset-4 hover:no-underline">{words.openReal}</a></p> : null}
          <div className="ask-open-buttons mt-2 flex gap-2">
            <button type="button" disabled={server === undefined || (open.real && !server?.live)} onClick={onOpen} className="f6-key mb-1 flex min-h-11 flex-1 items-center justify-center gap-2 px-3 disabled:opacity-60"><Play size={17} aria-hidden />{words.onward}</button>
            <button type="button" onClick={onDrop} className="f6-key plain mb-1 min-h-11 px-3">{words.drop}</button>
          </div>
        </section>
      ) : null}
      {asked ? (
        <>
          <h2 className="f6-big text-[2.2rem]">{words.asks(lead)}</h2>
          <p role="status" className="leading-snug font-semibold">{note}</p>
        </>
      ) : <h2 className="f6-big text-[2.6rem]">{words.question}</h2>}
      <Field lang={look.lang} big value={typed} onChange={onType} onSend={() => onSend(typed)} label={asked ? words.reply(lead) : words.question} hint={asked ? words.reply(lead) : words.type} send={asked ? words.send : words.give} />
      <Files lang={look.lang} live={view.live} request={typed} />
      {note && !asked ? <p role="status" className="leading-snug font-semibold">{lead}: {note}</p> : null}
      </div>
      {asked ? null : (
        <div className="ask-examples flex min-w-0 flex-col gap-2 md:row-span-2">
          <div className="ask-examples-title mt-1 flex flex-wrap items-baseline justify-between gap-x-4"><h3 className="font-semibold">{words.who}</h3><a href={to(jobPlace(null, look.lang))} className="inline-flex min-h-11 items-center underline decoration-2 underline-offset-4 hover:no-underline lg:min-h-0">{words.allJobs}</a></div>
          <ul className="flex flex-wrap gap-1.5">
            {words.roles.map((name, i) => <li key={name}><button type="button" aria-pressed={who === i} onClick={() => pick(who === i ? null : i)} className="min-h-11 border-2 border-[var(--ink)] px-3 leading-tight hover:bg-[var(--cool)] aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--soft)] lg:min-h-9">{name}</button></li>)}
          </ul>
          <p className="flex flex-wrap items-baseline gap-x-3 leading-snug">{mine ? mine.line : words.orTry}
            {me === "coder" ? <button type="button" onClick={() => { chooseLook(LOOKS.night); void director.setLook(LOOKS.night); }} className="min-h-11 font-semibold underline decoration-2 underline-offset-4 hover:no-underline lg:min-h-0">{words.code}</button> : null}
            {me === "teacher" ? <a href={`${to("learn")}#class`} className="inline-flex min-h-11 items-center font-semibold underline decoration-2 underline-offset-4 hover:no-underline lg:min-h-0">{words.teach}</a> : null}
          </p>
          <ul className="grid gap-1.5 lg:grid-cols-2 lg:gap-2.5">
            {tries.map(([ask, Sign]) => {
              return <li key={ask}><button type="button" onClick={() => onSend(ask)} className="flex h-full min-h-12 w-full items-center gap-2.5 border-2 border-[var(--ink)] px-2.5 py-1 text-left leading-tight hover:bg-[var(--cool)] lg:min-h-15 xl:gap-3.5 xl:px-4 xl:text-[19px]"><Sign aria-hidden size={22} className="shrink-0" />{ask}</button></li>;
            })}
          </ul>
          {past ? <button type="button" onClick={onPast} className="flex min-h-11 items-center gap-2 text-left font-semibold underline decoration-2 underline-offset-4 hover:no-underline"><History size={19} aria-hidden className="shrink-0" />{words.past} ({past})</button> : null}
        </div>
      )}
      <div className="ask-connect mt-auto flex flex-wrap items-center gap-x-4 leading-snug">
        {asked ? null : <p>{hard ? <hard.Words lang={look.lang}>{free}</hard.Words> : free}</p>}
        {server?.live ? (
          <span role="group" aria-label={words.connect} className="flex border-2 border-[var(--ink)]">
            {[true, false].map((live) => <button key={String(live)} type="button" aria-pressed={view.live === live} onClick={() => { if (live !== view.live) director.setCrew(live ? liveCrew : director.script); }} className="min-h-11 px-3 aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--soft)] lg:min-h-9">{live ? words.live : words.script}</button>)}
          </span>
        ) : <a href={to("connect")} className="inline-flex min-h-11 items-center underline decoration-2 underline-offset-4 hover:no-underline lg:min-h-8">{words.connect}</a>}
      </div>
    </div>
  );
}
