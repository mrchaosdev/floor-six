import { useState } from "react";
import { ChevronDown, UserPlus } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import { Words } from "../Word";
import { lesson } from "@/content/lesson";
import { speech } from "@/content/speech";
import { MODELS, listed, rateOf } from "@/team/cost";
import { newcomer } from "@/content/newcomer";
import { STAFF, freeDesk, isOwn, makerName, owns, person, type OwnId, type Role } from "@/team/staff";
import { Portrait } from "../Portrait";
import { ModelPick } from "../ModelPick";
import { teamsFor } from "./teams";
import { Rename } from "./Rename";
import { KeptTeams } from "./KeptTeams";
import { Newcomer } from "./Newcomer";

/** Who works here, on which model, and who has the day off. */
export function Staff({ director, view }: { director: Director; view: View }) {
  const [askFirst, setAskFirst] = useState(true);
  /** On a phone each person is one line, and one of them is open. */
  const [open, setOpen] = useState<Role | null>(null);
  /** Whose work is being written down: somebody new, or somebody you added before. */
  const [writing, setWriting] = useState<OwnId | "new" | null>(null);
  const [leaving, setLeaving] = useState<OwnId | null>(null);
  const { away, look, models } = view;
  const { ui, people } = look;
  const words = lesson(look.lang);
  const more = newcomer(look.lang);
  const price = (id: Role) => {
    const { maker, tier } = director.model(id);
    const found = rateOf(MODELS[maker][tier]);
    return found ? ui.price(listed(found.input, look.lang), listed(found.output, look.lang)) : words.cost.noPrice;
  };

  return (
    <section id="staff" className="staff bg-[var(--cool)] px-5 pt-5 pb-6 sm:px-8 lg:py-8">
      <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{ui.staffTitle}</h1>
      <p className="mt-2 max-w-[80ch]"><Words lang={look.lang}>{ui.staffIntro}</Words></p>
      <div className="staff-makers mt-5 grid gap-3 border-[3px] border-[var(--ink)] bg-white px-4 py-3 text-[var(--ink)] lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-10">
        <div className="staff-makers-intro"><h2 className="f6-big text-2xl">{words.makers.title}</h2><p className="mt-1 max-w-[62ch]"><Words lang={look.lang}>{words.makers.intro}</Words></p></div>
        <div role="group" aria-label={words.makers.title} className="staff-makers-buttons flex flex-wrap gap-3 pb-1">
          {teamsFor(view.live ? view.ready : []).map(({ id, makers: team }) => {
            const needs = [...new Set(Object.values(team))].filter((maker) => !view.ready.includes(maker));
            const on = STAFF.every((item) => view.makers[item.id] === team[item.id]);
            return <button key={id} type="button" aria-pressed={on} disabled={needs.length > 0} title={needs.length ? `${needs.map((maker) => makerName(maker, look.lang)).join(", ")}: ${words.makers.noKey}` : undefined} onClick={() => director.setMakers(team)} className={cn("f6-key px-4 py-1.5 disabled:pointer-events-none disabled:opacity-50", !on && "plain")}>{id === "mix" ? words.makers.mix : words.makers.all(makerName(id, look.lang))}</button>;
          })}
        </div>
      </div>
      <KeptTeams key={STAFF.length} director={director} view={view} />
      <ul className="mt-5 grid md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        {STAFF.map(({ id, name }) => {
          const off = away.includes(id);
          const mine = isOwn(id);
          const { body, never, job } = mine ? { ...person(id), job: more.kinds[person(id).kind as keyof typeof more.kinds] } : people[id];
          const folded = open !== id && "max-md:hidden";
          return (
            <li key={id} className="flex flex-col gap-2 border-[3px] border-[var(--ink)] bg-white text-[var(--ink)] max-md:not-first:border-t-0 md:p-3.5">
              <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)} className={cn("flex min-h-14 w-full items-center gap-3 px-3 text-left md:hidden", open === id && "bg-[var(--soft)]")}>
                <Portrait id={id} size={2} off={off} />
                <span className="f6-big shrink-0 text-2xl">{name}</span>
                <span className={cn("min-w-0 flex-1 truncate", off && "line-through opacity-70")}>{job}</span>
                <ChevronDown aria-hidden size={20} className={cn("shrink-0", open === id && "rotate-180")} />
              </button>
              {mine && writing === id ? <div className={cn("staff-writing flex flex-1 flex-col max-md:px-3 max-md:pb-3", folded)}><Newcomer director={director} view={view} old={owns().find((one) => one.id === id)} onClose={() => setWriting(null)} /></div> : <>
              <div className={cn("staff-person flex items-center gap-4 max-md:px-3", folded)}>
                <span className="max-md:hidden"><Portrait id={id} size={4} off={off} /></span>
                <div className="staff-name min-w-0 flex-1"><Rename key={name} name={name} label={ui.rename} taken={look.words?.taken ?? speech(look.lang).words.taken} onRename={(next) => director.rename(id, next)} /><p className="font-semibold">{job}</p></div>
              </div>
              <p className={cn("leading-snug max-md:px-3", folded)}>{body} <b className="font-semibold">{never}.</b></p>
              {mine ? (
                <p className={cn("flex flex-wrap gap-x-5 text-base font-semibold max-md:px-3 [&>button]:min-h-11 [&>button]:underline [&>button]:decoration-2 [&>button]:underline-offset-4 hover:[&>button]:no-underline md:[&>button]:min-h-0", folded)}>
                  {leaving === id ? <><button type="button" onClick={() => { setLeaving(null); director.drop(id); }}>{more.sure}: {name}</button><button type="button" autoFocus onClick={() => setLeaving(null)}>{more.stay}</button></>
                    : <><button type="button" onClick={() => { setLeaving(null); setWriting(id); }}>{more.change}</button><button type="button" onClick={() => setLeaving(id)}>{more.drop}</button></>}
                </p>
              ) : null}
              <div className={cn("staff-model mt-auto flex items-center gap-4 pt-1 max-md:px-3", folded)}>
                <label className="min-w-0 flex-1 text-base">
                  <span className="sr-only">{ui.model}, {name}</span>
                  <ModelPick view={view} label={`${ui.model}, ${name}`} value={director.model(id)} top={id === "lead" ? "opus" : models.lead} onPick={(tier, maker) => director.setModel(id, tier, maker)} className="block w-full cursor-pointer border-2 border-[var(--ink)] bg-white px-2 py-1 font-semibold" />
                </label>
                <p className="shrink-0 text-base font-semibold">{id === "lead" ? ui.neverOff : <button type="button" aria-pressed={off} onClick={() => director.setHired(id, off)} className="underline decoration-2 underline-offset-4 hover:no-underline">{off ? ui.back : ui.off}</button>}</p>
              </div>
              <p className={cn("text-[15px] max-md:px-3 max-md:pb-3", folded)}>{price(id)}</p>
              </>}
            </li>
          );
        })}
        <li className={cn("flex flex-col gap-2 border-[3px] border-[var(--ink)] p-3.5 max-md:border-t-0", writing === "new" ? "bg-white text-[var(--ink)]" : "border-dashed")}>
          {writing === "new" ? <Newcomer director={director} view={view} onClose={() => setWriting(null)} /> : (
            <>
              <p className="max-w-[46ch] leading-snug">{freeDesk() ? more.intro : more.full}</p>
              {freeDesk() ? <button type="button" onClick={() => setWriting("new")} className="f6-key plain mt-auto mb-1 flex items-center gap-2 self-start px-4 py-1.5"><UserPlus aria-hidden size={19} />{more.add}</button> : null}
            </>
          )}
        </li>
      </ul>
      <div className={cn("staff-before mt-5 flex flex-wrap items-center gap-x-8 gap-y-1.5 max-md:sticky max-md:z-10 max-md:-mx-5 max-md:border-t-[3px] max-md:border-[var(--ink)] max-md:bg-[var(--cool)] max-md:px-5 max-md:pt-2 max-md:pb-3", view.phase !== "idle" && !director.auto ? "bottom-14" : "bottom-0")}>
        <p className="mr-auto font-semibold md:text-lg">{ui.before}</p>
        <div role="radiogroup" aria-label={ui.before} className="staff-before-buttons flex gap-3">
          {[[true, ui.askMe], [false, ui.justRun]].map(([value, label]) => <button key={String(label)} type="button" role="radio" aria-checked={askFirst === value} onClick={() => { director.askFirst = value as boolean; setAskFirst(value as boolean); if (!value && view.phase === "asking") director.approve(); }} className={cn("f6-key px-4 py-1.5 whitespace-nowrap max-md:px-3", askFirst !== value && "plain")}>{label}</button>)}
        </div>
      </div>
    </section>
  );
}
