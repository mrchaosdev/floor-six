import { useState } from "react";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import { Words } from "../Word";
import { lesson } from "@/content/lesson";
import { speech } from "@/content/speech";
import { MODELS, listed, rateOf } from "@/team/cost";
import { STAFF, makerName, type Role } from "@/team/staff";
import { Portrait } from "../Portrait";
import { ModelPick } from "../ModelPick";
import { teamsFor } from "./teams";
import { Rename } from "./Rename";

/** Who works here, on which model, and who has the day off. */
export function Staff({ director, view }: { director: Director; view: View }) {
  const [askFirst, setAskFirst] = useState(true);
  const { away, look, models } = view;
  const { ui, people } = look;
  const words = lesson(look.lang);
  const price = (id: Role) => {
    const { maker, tier } = director.model(id);
    const found = rateOf(MODELS[maker][tier]);
    return found ? ui.price(listed(found.input, look.lang), listed(found.output, look.lang)) : words.cost.noPrice;
  };

  return (
    <section id="staff" className="staff bg-[var(--cool)] px-5 py-6 sm:px-8 lg:py-8">
      <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{ui.staffTitle}</h1>
      <p className="mt-2 max-w-[80ch]"><Words lang={look.lang}>{ui.staffIntro}</Words></p>
      <div className="staff-makers mt-5 grid gap-4 border-[3px] border-[var(--ink)] bg-white px-4 py-3 text-[var(--ink)] lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-10">
        <div className="staff-makers-intro"><h2 className="f6-big text-2xl">{words.makers.title}</h2><p className="mt-1 max-w-[62ch]"><Words lang={look.lang}>{words.makers.intro}</Words></p></div>
        <div role="group" aria-label={words.makers.title} className="staff-makers-buttons flex flex-wrap gap-3 pb-1">
          {teamsFor(view.live ? view.ready : []).map(({ id, makers: team }) => {
            const needs = [...new Set(Object.values(team))].filter((maker) => !view.ready.includes(maker));
            const on = STAFF.every((item) => view.makers[item.id] === team[item.id]);
            return <button key={id} type="button" aria-pressed={on} disabled={needs.length > 0} title={needs.length ? `${needs.map((maker) => makerName(maker, look.lang)).join(", ")}: ${words.makers.noKey}` : undefined} onClick={() => director.setMakers(team)} className={cn("f6-key px-4 py-1.5 disabled:pointer-events-none disabled:opacity-50", !on && "plain")}>{id === "mix" ? words.makers.mix : words.makers.all(makerName(id, look.lang))}</button>;
          })}
        </div>
      </div>
      <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {STAFF.map(({ id, name }) => {
          const off = away.includes(id);
          const { job, body, never } = people[id];
          return (
            <li key={id} className="flex flex-col gap-2 border-[3px] border-[var(--ink)] bg-white p-3.5 text-[var(--ink)]">
              <div className="staff-person flex items-center gap-4">
                <Portrait id={id} size={4} off={off} />
                <div className="staff-name min-w-0 flex-1"><Rename key={name} name={name} label={ui.rename} taken={look.words?.taken ?? speech(look.lang).words.taken} onRename={(next) => director.rename(id, next)} /><p className="font-semibold">{job}</p></div>
              </div>
              <p className="leading-snug">{body} <b className="font-semibold">{never}.</b></p>
              <div className="staff-model mt-auto flex items-center gap-4 pt-1">
                <label className="min-w-0 flex-1 text-base">
                  <span className="sr-only">{ui.model}, {name}</span>
                  <ModelPick view={view} label={`${ui.model}, ${name}`} value={director.model(id)} top={id === "lead" ? "opus" : models.lead} onPick={(tier, maker) => director.setModel(id, tier, maker)} className="block w-full cursor-pointer border-2 border-[var(--ink)] bg-white px-2 py-1 font-semibold" />
                </label>
                <p className="shrink-0 text-base font-semibold">{id === "lead" ? ui.neverOff : <button type="button" aria-pressed={off} onClick={() => director.setHired(id, off)} className="underline decoration-2 underline-offset-4 hover:no-underline">{off ? ui.back : ui.off}</button>}</p>
              </div>
              <p className="text-[15px]">{price(id)}</p>
            </li>
          );
        })}
      </ul>
      <div className="staff-before mt-5 flex flex-wrap items-center gap-x-8 gap-y-4">
        <p className="mr-auto text-lg font-semibold">{ui.before}</p>
        <div role="radiogroup" aria-label={ui.before} className="staff-before-buttons flex gap-3">
          {[[true, ui.askMe], [false, ui.justRun]].map(([value, label]) => <button key={String(label)} type="button" role="radio" aria-checked={askFirst === value} onClick={() => { director.askFirst = value as boolean; setAskFirst(value as boolean); if (!value && view.phase === "asking") director.approve(); }} className={cn("f6-key px-4 py-1.5", askFirst !== value && "plain")}>{label}</button>)}
        </div>
      </div>
    </section>
  );
}
