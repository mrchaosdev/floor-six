import { useState } from "react";
import { Check, ChevronDown, Copy, Package, Play, Plus, Trash2, TriangleAlert, Undo2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { toPrompt } from "@/content/prompts";
import { TAKE, templates } from "@/content/templates";
import { coach } from "@/team/coach";
import { KINDS, OWN_LIMIT, TYPES, toJob, type OwnPart, type OwnPlan, type OwnType } from "@/team/own";
import { PAINT } from "@/lib/paint";
import { alone, schedule } from "@/team/schedule";
import { isOwn, owns, person, workers, type Kind, type Role } from "@/team/staff";
import { PlanMap } from "../PlanCard";
import { SharePlan } from "../SharePlan";
import { shelf } from "@/content/shelf";
import { Shelf } from "../Shelf";
import { save as saveFile } from "@/team/export/save";
import { PLAN_LIMIT, PLAN_NAME, dropPlan, hasAside, keepPlan, namedPlans, save, saved, swapBack, swapIn } from "./saved";

let count = 0;
const fresh = () => `own-${Date.now().toString(36)}-${count++}`;

const box = "block w-full border-[3px] border-[var(--ink)] bg-white py-2 text-[var(--ink)] placeholder:text-[#5d6078]";

/** You split the job yourself. The coach tells you what will go wrong, and the floor lets you find out. `given` came with a link, for browsers that save nothing. */
export function PlanYourOwn({ director, view, given, onRun }: { director: Director; view: View; given?: OwnPlan; onRun: () => void }) {
  const { lang } = view.look;
  const vi = lang === "vi";
  const words = lesson(lang).own;
  const [plan, setPlan] = useState<OwnPlan>(() => saved() ?? given ?? words.sample);
  const [aside, setAside] = useState(hasAside);
  const [mine, setMine] = useState(namedPlans);
  const [copied, setCopied] = useState<"" | "yes" | "no" | { skill: string }>("");
  /** The part that is unfolded. The others keep to one line. */
  const [open, setOpen] = useState<string | null>(null);
  const keep = (next: OwnPlan) => { setPlan(next); setCopied(""); save(next); };
  const change = (id: string, next: Partial<OwnPart>) => keep({ ...plan, parts: plan.parts.map((part) => (part.id === id ? { ...part, ...next } : part)) });
  const { parts } = plan;
  const prepared = templates(lang);
  const same = (one: OwnPlan, other: OwnPlan) => JSON.stringify(one) === JSON.stringify(other);
  /** What you wrote yourself steps aside and can be taken back. A plan nobody changed is not worth keeping. */
  const written = () => ![words.sample, ...[...templates("vi"), ...templates("en"), ...mine].map((one) => one.plan)].some((one) => same(one, plan));
  const take = (next: OwnPlan) => {
    if (written()) swapIn(next, plan);
    keep(next);
    setOpen(null);
    setAside(hasAside());
  };

  const tips = coach(plan, vi, view.away.includes("review") ? person("review").name : null);
  const ready = Boolean(plan.ask.trim()) && parts.every((part) => part.title.trim());
  const day = schedule(parts.map((part) => part.needs.map((id) => parts.findIndex((other) => other.id === id))), workers().length);
  /** Somebody you added may be gone again; then the part is for anyone of that kind. */
  const added = (part: OwnPart) => owns().find(({ id }) => id === part.who);
  const single = alone(parts.length);
  const span = Math.max(day.total, single);
  const who = (kind: Kind) => (kind === "make" ? `${person("make1").name}, ${person("make2").name}` : person(kind as Role).name);

  const run = () => {
    void director.lead(toJob(plan, lang));
    onRun();
  };
  const handed = () => {
    const job = toJob(plan, lang);
    const owner = Object.fromEntries(job.tasks.map((task) => [task.id, task.who]));
    const tier = Object.fromEntries(job.tasks.map((task) => [task.id, view.models[task.who]]));
    const maker = Object.fromEntries(job.tasks.map((task) => [task.id, view.makers[task.who]]));
    return [{ job, owner, tier, maker, status: {} }, !view.away.includes("review")] as const;
  };
  const copy = async () => { try { await navigator.clipboard.writeText(toPrompt(...handed())); setCopied("yes"); } catch { setCopied("no"); } };
  /** Whatever makes the files is fetched now, because most people never need it. */
  const skill = async () => { const { toSkill } = await import("@/team/export/skill"); const { name, file } = toSkill(...handed()); saveFile(`${name}-claude-code.zip`, file, "application/zip"); setCopied({ skill: name }); };

  return (
    <section id="plan" className="plan-your-own bg-[var(--wall)] px-5 py-6 text-[var(--ink)] sm:px-8 lg:py-8">
      <div className="plan-your-own-body grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,1fr)_25rem] min-[100rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_25rem]">
        <div className="plan-your-own-form min-w-0">
          <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{words.title}</h1>
          <p className="mt-2 max-w-[80ch]">{tips.length ? words.intro : shelf(lang).fine}</p>
          <div role="group" aria-label={TAKE[lang]} className="plan-your-own-ready mt-4">
            <p className="font-semibold">{TAKE[lang]}</p>
            <div className="plan-your-own-names mt-1.5 flex flex-wrap gap-1.5">
              {prepared.map(({ name, plan: one }) => <button key={name} type="button" aria-pressed={same(one, plan)} onClick={() => take(one)} className="min-h-11 border-2 border-[var(--ink)] bg-white px-3 leading-tight hover:bg-[var(--cool)] aria-pressed:bg-[var(--ink)] aria-pressed:text-white lg:min-h-9">{name}</button>)}
            </div>
          </div>
          <label className="mt-4 block font-semibold">{words.ask}<input value={plan.ask} maxLength={300} onChange={(event) => keep({ ...plan, ask: event.target.value })} className={cn(box, "mt-1 px-3 text-lg font-normal")} /></label>
          <ol className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-2.5">
            {parts.map((part, i) => (
              <li key={part.id} className="border-[3px] border-[var(--ink)] bg-white px-3.5 py-2 text-[var(--ink)]">
                <div className="plan-your-own-part flex flex-wrap items-center gap-x-3 lg:flex-nowrap">
                  <span className="f6-big w-5 shrink-0 text-3xl">{i + 1}</span>
                  <input aria-label={`${words.name} ${i + 1}`} value={part.title} maxLength={60} placeholder={words.name} onChange={(event) => change(part.id, { title: event.target.value })} className="min-w-0 flex-1 border-b-2 border-dashed border-[var(--ink)]/50 bg-transparent py-1 text-lg lg:max-w-[16rem] font-semibold placeholder:font-normal placeholder:text-[#5d6078] focus:border-solid" />
                  <button type="button" aria-expanded={open === part.id} onClick={() => setOpen(open === part.id ? null : part.id)} className="flex min-h-11 min-w-0 items-center gap-2 text-left text-base hover:underline max-lg:order-last max-lg:w-full lg:flex-1">
                    <span className="sr-only">{words.open} {i + 1}.</span>
                    <span className="min-w-0 flex-1 truncate">{open === part.id ? "" : <><b className="font-semibold">{words.goal}:</b> {part.goal || "?"}</>}</span>
                    <span className="shrink-0 max-sm:hidden">{open === part.id ? "" : `${added(part)?.name ?? words.kinds[part.kind]}, ${words.types[part.type].toLowerCase()}`}</span>
                    <ChevronDown aria-hidden size={20} className={cn("shrink-0", open === part.id && "rotate-180")} />
                  </button>
                  <button type="button" aria-label={`${words.remove} ${i + 1}`} disabled={parts.length === 1} onClick={() => keep({ ...plan, parts: parts.filter((other) => other !== part).map((other) => ({ ...other, needs: other.needs.filter((id) => id !== part.id) })) })} className="grid size-11 shrink-0 place-items-center enabled:hover:bg-[var(--ink)] enabled:hover:text-white disabled:opacity-30"><Trash2 size={19} /></button>
                </div>
                {open === part.id ? <div className="plan-your-own-open pb-2">
                <div className="plan-your-own-fields mt-2 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_9rem]">
                  <label className="text-base font-semibold">{words.goal}<input value={part.goal} maxLength={140} placeholder={words.goalHint} onChange={(event) => change(part.id, { goal: event.target.value })} className={cn(box, "mt-1 px-3 font-normal")} /></label>
                  <label className="text-base font-semibold">{words.who}<select value={added(part)?.id ?? part.kind} onChange={({ target: { value } }) => change(part.id, isOwn(value) ? { kind: person(value).kind as Kind, who: value } : { kind: value as Kind, who: undefined })} className={cn(box, "mt-1 cursor-pointer px-2 font-normal")}>{KINDS.map((kind) => <option key={kind} value={kind}>{words.kinds[kind]} ({who(kind)})</option>)}{owns().map(({ id, name, body }) => <option key={id} value={id}>{name}: {body.length > 50 ? `${body.slice(0, 48).trim()}…` : body}</option>)}</select></label>
                  <label className="text-base font-semibold">{words.type}<select value={part.type} onChange={(event) => change(part.id, { type: event.target.value as OwnType })} className={cn(box, "mt-1 cursor-pointer px-2 font-normal")}>{TYPES.map((type) => <option key={type} value={type}>{words.types[type]}</option>)}</select></label>
                </div>
                {i ? (
                  <fieldset className="mt-3 flex flex-wrap items-center gap-2 text-base">
                    <legend className="float-left mr-1 font-semibold">{words.waits}</legend>
                    {parts.slice(0, i).map((other, n) => {
                      const on = part.needs.includes(other.id);
                      return <button key={other.id} type="button" aria-pressed={on} onClick={() => change(part.id, { needs: on ? part.needs.filter((id) => id !== other.id) : [...part.needs, other.id] })} className={cn("flex min-h-9 max-w-full items-center gap-1.5 border-2 border-[var(--ink)] px-2.5", on ? "bg-[var(--ink)] text-white" : "hover:bg-[var(--ink)]/10")}>{on ? <Check size={16} className="shrink-0" /> : null}<span className="truncate">{n + 1}. {other.title || "..."}</span></button>;
                    })}
                  </fieldset>
                ) : null}
                </div> : null}
              </li>
            ))}
          </ol>
          {parts.length < OWN_LIMIT ? <button type="button" onClick={() => { const id = fresh(); setOpen(id); keep({ ...plan, parts: [...parts, { id, title: "", goal: "", kind: "make", type: "text", needs: [] }] }); }} className="f6-key plain mt-3 flex items-center gap-2 px-4 py-1.5"><Plus size={18} />{words.add}</button> : <p className="mt-5 font-semibold">{words.full}</p>}
          <div className="plan-your-own-shelf mt-5"><Shelf lang={lang} what="plan" items={mine.map(({ name }) => name)} now={mine.find((one) => same(one.plan, plan))?.name} most={PLAN_NAME} room={PLAN_LIMIT} suggested={plan.ask} disabled={!ready}
            onKeep={(name) => { const kept = keepPlan(name, plan); setMine(kept); return kept.some((one) => one.name === name && same(one.plan, plan)); }} onPick={(name) => take(mine.find((one) => one.name === name)!.plan)} onDrop={(name) => setMine(dropPlan(name))} /></div>
        </div>

        <div className="plan-your-own-map border-[3px] border-[var(--ink)] bg-white p-5 max-xl:order-last"><PlanMap view={view} plan={plan} /></div>

        <aside aria-label={words.coach} className="plan-your-own-coach xl:max-[100rem]:col-start-2 xl:max-[100rem]:row-start-1 xl:max-[100rem]:row-span-2 border-[3px] border-[var(--ink)] bg-[var(--t0)] px-4 py-3.5 text-white xl:sticky xl:top-20">
          <h2 className="f6-big text-3xl">{words.coach}</h2>
          <ul aria-live="polite" className="mt-2 grid gap-2 text-[16px] leading-snug">
            {tips.length ? tips.map((tip) => <li key={tip.id} className="flex gap-2.5"><TriangleAlert size={20} aria-hidden className={cn("mt-0.5 shrink-0", tip.bad ? "text-[#ff8d85]" : "text-[#ffdc5e]")} />{tip.text}</li>) : <li className="flex gap-2.5"><Check size={20} aria-hidden className="mt-0.5 shrink-0 text-[#7be3a2]" />{words.fine}</li>}
          </ul>
          <dl className="mt-3 grid gap-2 border-t-2 border-[var(--t2)] pt-2.5 text-base">
            {([[words.one, single], [words.team, day.total]] as const).map(([label, n]) => <div className="plan-your-own-count grid grid-cols-[1fr_auto] gap-x-3" key={label}><dt>{label}</dt><dd className="font-semibold">{words.steps(n)}</dd><dd aria-hidden className="col-span-2 mt-0.5 h-2 bg-[var(--t2)]"><i className="block h-full" style={{ width: `${(n / span) * 100}%`, background: label === words.one ? PAINT.check : "var(--hot2)" }} /></dd></div>)}
          </dl>
          <div className="plan-your-own-buttons mt-4 grid gap-2">
            <button type="button" disabled={!ready} onClick={run} className="flex items-center justify-center gap-2 bg-[var(--hot2)] px-4 py-2 text-lg font-semibold text-[var(--ink)] enabled:hover:bg-white disabled:opacity-50"><Play size={19} />{words.run}</button>
            <SharePlan view={view} plan={plan} disabled={!ready} className="bg-white text-[var(--ink)] enabled:hover:bg-[var(--cool)]" />
            <button type="button" disabled={!ready} onClick={() => void copy()} className="flex items-center justify-center gap-2 border-2 border-[var(--t4)] px-4 py-2 font-semibold enabled:hover:bg-white enabled:hover:text-[var(--ink)] disabled:opacity-50"><Copy size={17} />{words.copy}</button>
            <button type="button" disabled={!ready} onClick={() => void skill()} title={words.skillWhy} className="flex items-center justify-center gap-2 border-2 border-[var(--t4)] px-4 py-2 font-semibold enabled:hover:bg-white enabled:hover:text-[var(--ink)] disabled:opacity-50"><Package size={17} />{words.skill}</button>
            {aside ? <button type="button" onClick={() => { const back = swapBack(written() ? plan : undefined); if (back) keep(back); setOpen(null); setAside(hasAside()); }} className="flex items-center justify-center gap-2 py-1 font-semibold underline decoration-2 underline-offset-4 hover:no-underline"><Undo2 size={17} />{words.share.back}</button> : null}
            <button type="button" onClick={() => take(words.sample)} className="flex items-center justify-center gap-2 py-1 text-[var(--t4)] hover:text-white"><X size={16} />{words.reset}</button>
            <p role="status" className="text-base">{copied === "yes" ? lesson(lang).copied : copied === "no" ? lesson(lang).copyFailed : copied ? words.skillSaved(copied.skill) : view.live ? words.live : words.script}</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
