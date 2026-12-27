import { useState } from "react";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import { lesson } from "@/content/lesson";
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
    <section id="staff" className="staff scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--cool)] px-5 py-16 sm:px-8 lg:py-24">
      <h2 className="f6-big max-w-[17ch] text-[clamp(2.8rem,6vw,6rem)]">{ui.staffTitle}</h2>
      <p className="mt-5 max-w-[54ch] text-xl">{ui.staffIntro}</p>
      <div className="staff-makers mt-8 grid gap-4 border-[3px] border-[var(--ink)] bg-white px-5 py-4 text-[var(--ink)] lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-10">
        <div className="staff-makers-intro"><h3 className="f6-big text-3xl">{words.makers.title}</h3><p className="mt-1 max-w-[62ch]">{words.makers.intro}</p></div>
        <div role="group" aria-label={words.makers.title} className="staff-makers-buttons flex flex-wrap gap-3 pb-1">
          {teamsFor(view.live ? view.ready : []).map(({ id, makers: team }) => {
            const needs = [...new Set(Object.values(team))].filter((maker) => !view.ready.includes(maker));
            const on = STAFF.every((item) => view.makers[item.id] === team[item.id]);
            return <button key={id} type="button" aria-pressed={on} disabled={needs.length > 0} title={needs.length ? `${needs.map((maker) => makerName(maker, look.lang)).join(", ")}: ${words.makers.noKey}` : undefined} onClick={() => director.setMakers(team)} className={cn("f6-key px-4 py-1.5 disabled:pointer-events-none disabled:opacity-50", !on && "plain")}>{id === "mix" ? words.makers.mix : words.makers.all(makerName(id, look.lang))}</button>;
          })}
        </div>
      </div>
      <ul className="mt-10 border-t-[3px] border-[var(--ink)]">
        {STAFF.map(({ id, name }) => {
          const off = away.includes(id);
          const { job, body, never } = people[id];
          return (
            <li key={id} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b-2 border-[var(--ink)]/40 py-3.5 max-sm:grid-cols-[4rem_minmax(0,1fr)] max-sm:gap-y-1 lg:grid-cols-[4rem_13rem_minmax(0,1fr)_16rem_10rem]">
              <Portrait id={id} size={4} off={off} />
              <div className="staff-person"><Rename key={name} name={name} label={ui.rename} taken={look.words[look.lang].taken} onRename={(next) => director.rename(id, next)} /><p className="font-semibold">{job}</p></div>
              <p className="order-last col-span-full max-w-[56ch] leading-snug lg:order-none lg:col-span-1">{body} <b className="font-semibold">{never}.</b></p>
              <label className="order-last col-span-full text-base lg:order-none lg:col-span-1">
                <span className="sr-only">{ui.model}, {name}</span>
                <ModelPick view={view} label={`${ui.model}, ${name}`} value={director.model(id)} top={id === "lead" ? "opus" : models.lead} onPick={(tier, maker) => director.setModel(id, tier, maker)} className="block w-full cursor-pointer border-[3px] border-[var(--ink)] bg-white px-2.5 py-1.5 text-lg font-semibold" />
                {price(id)}
              </label>
              <p className="font-semibold max-sm:col-start-2 sm:text-right">{id === "lead" ? ui.neverOff : <button type="button" aria-pressed={off} onClick={() => director.setHired(id, off)} className="underline decoration-[3px] underline-offset-4 hover:no-underline">{off ? ui.back : ui.off}</button>}</p>
            </li>
          );
        })}
      </ul>
      <div className="staff-before mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
        <p className="mr-auto text-xl font-semibold">{ui.before}</p>
        <div role="radiogroup" aria-label={ui.before} className="staff-before-buttons flex gap-3">
          {[[true, ui.askMe], [false, ui.justRun]].map(([value, label]) => <button key={String(label)} type="button" role="radio" aria-checked={askFirst === value} onClick={() => { director.askFirst = value as boolean; setAskFirst(value as boolean); if (!value && view.phase === "asking") director.approve(); }} className={cn("f6-key px-4 py-1.5", askFirst !== value && "plain")}>{label}</button>)}
        </div>
      </div>
    </section>
  );
}
