import { Cake, Croissant, Mountain, PartyPopper, Rocket, TrendingDown, Truck, Wallet, type LucideIcon } from "lucide-react";
import type { Director, View } from "@/team/director";
import { workspace } from "@/content/workspace";
import { type Server, liveCrew } from "@/team/live";
import { person } from "@/team/staff";
import { Past } from "../Past";
import { Field } from "./Field";

/** A sign for each job to try, in the order the look lists them. */
const SIGNS: Record<View["look"]["id"], LucideIcon[]> = { office: [Croissant, TrendingDown, Truck], farm: [PartyPopper], night: [Rocket] };

const IDEAS: Record<View["look"]["lang"], LucideIcon[]> = { en: [Cake], vi: [Cake, Mountain, Wallet] };

/** Before a job there is one question, a few jobs to try and nothing else. `note` is what the lead said last, when that was to you. */
export function Ask({ director, view, server, typed, onType, onSend, note }: { director: Director; view: View; server: Server | null | undefined; typed: string; onType: (text: string) => void; onSend: (text: string) => void; note: string }) {
  const { look } = view;
  const words = workspace(look);
  const lead = person("lead").name;
  // A question from the lead is the thing to answer now, so the jobs to try step aside.
  const asked = /[?？]/.test(note);
  return (
    <div className="flex min-w-0 shrink-0 flex-col gap-2 bg-[var(--soft)] px-4 py-3 text-[var(--t0)] lg:w-[19rem] lg:overflow-y-auto">
      {asked ? (
        <>
          <h2 className="f6-big text-[2.2rem]">{words.asks(lead)}</h2>
          <p role="status" className="leading-snug font-semibold">{note}</p>
        </>
      ) : <h2 className="f6-big text-[2.6rem]">{words.question}</h2>}
      <Field big value={typed} onChange={onType} onSend={() => onSend(typed)} label={asked ? words.reply(lead) : words.question} hint={asked ? words.reply(lead) : words.type} send={asked ? words.send : words.give} />
      {asked ? null : (
        <>
          {note ? <p role="status" className="leading-snug font-semibold">{lead}: {note}</p> : null}
          <h3 className="mt-1 font-semibold">{words.orTry}</h3>
          <ul className="grid gap-1.5">
            {[...look.jobs.map(({ ask }, i) => [ask, SIGNS[look.id][i] ?? Rocket] as const), ...words.ideas.map((ask, i) => [ask, IDEAS[look.lang][i] ?? Rocket] as const)].map(([ask, Sign]) => {
              return <li key={ask}><button type="button" onClick={() => onSend(ask)} className="flex min-h-12 w-full items-center gap-2.5 border-2 border-[var(--ink)] px-2.5 py-1 text-left leading-tight hover:bg-[var(--cool)]"><Sign aria-hidden size={22} className="shrink-0" />{ask}</button></li>;
            })}
          </ul>
          <Past lang={look.lang} className="flex min-h-11 items-center gap-2 text-left font-semibold underline decoration-2 underline-offset-4 hover:no-underline" />
        </>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 leading-snug">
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
