import { cn } from "@/lib/cn";
import { Cake, Croissant, Mountain, PartyPopper, Play, Rocket, TrendingDown, Truck, Wallet, type LucideIcon } from "lucide-react";
import type { Director, View } from "@/team/director";
import { workspace } from "@/content/workspace";
import { type Server, liveCrew } from "@/team/live";
import { person } from "@/team/staff";
import type { Kept } from "@/team/kept";
import { Past } from "../Past";
import { Field } from "./Field";

/** A sign for each job to try, in the order the look lists them. */
const SIGNS: Record<View["look"]["id"], LucideIcon[]> = { office: [Croissant, TrendingDown, Truck], farm: [PartyPopper], night: [Rocket] };

const IDEAS: Record<View["look"]["lang"], LucideIcon[]> = { en: [Cake], vi: [Cake, Mountain, Wallet] };

/** Before a job there is one question, a few jobs to try and nothing else. `note` is what the lead said last, when that was to you. */
export function Ask({ director, view, server, typed, onType, onSend, note, open, onOpen, onDrop, full }: { full: boolean; director: Director; view: View; server: Server | null | undefined; typed: string; onType: (text: string) => void; onSend: (text: string) => void; note: string; open: Kept | null; onOpen: () => void; onDrop: () => void }) {
  const { look } = view;
  const words = workspace(look);
  const lead = person("lead").name;
  // A question from the lead is the thing to answer now, so the jobs to try step aside.
  const asked = /[?？]/.test(note);
  return (
    <div className={cn("ask", "flex min-w-0 shrink-0 flex-col gap-2 bg-[var(--soft)] px-4 py-3 text-[var(--t0)] md:grid md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-8 lg:flex lg:flex-1 lg:overflow-y-auto xl:grid xl:gap-x-12 xl:px-8 xl:py-6", full && "lg:justify-center xl:content-center xl:grid-rows-[auto_auto]")}>
      <div className="ask-question flex min-w-0 flex-col gap-2">
      {open && !asked ? (
        <section aria-label={words.open} className="ask-open border-[3px] border-[var(--ink)] bg-white p-2.5 leading-snug">
          <h2 className="font-semibold">{words.open}</h2>
          <p className="[overflow-wrap:anywhere]">{open.job.ask.split("\n", 1)[0]}</p>
          <p className="text-base">{open.asked ? words.openAsked : words.openDone(Object.keys(open.done).length, open.job.tasks.length)}</p>
          {open.real && !server?.live ? <p className="mt-1 text-base font-semibold"><a href="#api" className="underline decoration-2 underline-offset-4 hover:no-underline">{words.openReal}</a></p> : null}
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
      <Field big value={typed} onChange={onType} onSend={() => onSend(typed)} label={asked ? words.reply(lead) : words.question} hint={asked ? words.reply(lead) : words.type} send={asked ? words.send : words.give} />
      {note && !asked ? <p role="status" className="leading-snug font-semibold">{lead}: {note}</p> : null}
      </div>
      {asked ? null : (
        <div className="ask-examples flex min-w-0 flex-col gap-2 md:row-span-2">
          <h3 className="mt-1 font-semibold">{words.orTry}</h3>
          <ul className="grid gap-1.5">
            {[...look.jobs.map(({ ask }, i) => [ask, SIGNS[look.id][i] ?? Rocket] as const), ...words.ideas.map((ask, i) => [ask, IDEAS[look.lang][i] ?? Rocket] as const)].map(([ask, Sign]) => {
              return <li key={ask}><button type="button" onClick={() => onSend(ask)} className="flex min-h-12 w-full items-center gap-2.5 border-2 border-[var(--ink)] px-2.5 py-1 text-left leading-tight hover:bg-[var(--cool)]"><Sign aria-hidden size={22} className="shrink-0" />{ask}</button></li>;
            })}
          </ul>
          <Past lang={look.lang} className="flex min-h-11 items-center gap-2 text-left font-semibold underline decoration-2 underline-offset-4 hover:no-underline" />
        </div>
      )}
      <div className="ask-connect mt-auto flex flex-wrap items-center gap-x-4 leading-snug">
        {asked ? null : <p>{view.live ? words.liveCosts : words.demoFree}</p>}
        {server?.live ? (
          <span role="group" aria-label={words.connect} className="flex border-2 border-[var(--ink)]">
            {[true, false].map((live) => <button key={String(live)} type="button" aria-pressed={view.live === live} onClick={() => { if (live !== view.live) director.setCrew(live ? liveCrew : director.script); }} className="min-h-11 px-3 aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--soft)] lg:min-h-9">{live ? words.live : words.script}</button>)}
          </span>
        ) : <a href="#api" className="inline-flex min-h-11 items-center underline decoration-2 underline-offset-4 hover:no-underline lg:min-h-8">{words.connect}</a>}
      </div>
    </div>
  );
}
