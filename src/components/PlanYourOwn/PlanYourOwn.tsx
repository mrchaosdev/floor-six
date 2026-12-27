import { useState } from "react";
import { Check, Copy, Play, Plus, Trash2, TriangleAlert, Undo2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import { lesson, toPrompt } from "@/content/lesson";
import { KINDS, OWN_LIMIT, TYPES, coach, toJob, type OwnPart, type OwnPlan, type OwnType } from "@/team/own";
import { PAINT } from "@/lib/paint";
import { alone, schedule } from "@/team/schedule";
import { person, type Kind, type Role } from "@/team/staff";
import { SharePlan } from "../SharePlan";
import { hasAside, save, saved, swapBack } from "./saved";

let count = 0;
const fresh = () => `own-${Date.now().toString(36)}-${count++}`;

const box = "block w-full border-[3px] border-[var(--ink)] bg-white px-3 py-2 text-[var(--ink)] placeholder:text-[#5d6078]";

/** You split the job yourself. The coach tells you what will go wrong, and the floor lets you find out. `given` came with a link, for browsers that save nothing. */
export function PlanYourOwn({ director, view, given }: { director: Director; view: View; given?: OwnPlan }) {
  const { lang } = view.look;
  const vi = lang === "vi";
  const words = lesson(lang).own;
  const [plan, setPlan] = useState<OwnPlan>(() => saved() ?? given ?? words.sample);
  const [aside, setAside] = useState(hasAside);
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const keep = (next: OwnPlan) => { setPlan(next); setCopied(""); save(next); };
  const change = (id: string, next: Partial<OwnPart>) => keep({ ...plan, parts: plan.parts.map((part) => (part.id === id ? { ...part, ...next } : part)) });
  const { parts } = plan;

  const tips = coach(plan, vi, view.away.includes("review") ? person("review").name : null);
  const ready = Boolean(plan.ask.trim()) && parts.every((part) => part.title.trim());
  const day = schedule(parts.map((part) => part.needs.map((id) => parts.findIndex((other) => other.id === id))), 4);
  const single = alone(parts.length);
  const span = Math.max(day.total, single);
  const who = (kind: Kind) => (kind === "make" ? `${person("make1").name}, ${person("make2").name}` : person(kind as Role).name);

  const run = () => {
    void director.lead(toJob(plan, lang));
    document.getElementById("floor")?.scrollIntoView({ behavior: director.still ? "auto" : "smooth" });
  };
  const copy = async () => {
    const job = toJob(plan, lang);
    const owner = Object.fromEntries(job.tasks.map((task) => [task.id, task.who]));
    const tier = Object.fromEntries(job.tasks.map((task) => [task.id, view.models[task.who]]));
    const maker = Object.fromEntries(job.tasks.map((task) => [task.id, view.makers[task.who]]));
    try { await navigator.clipboard.writeText(toPrompt({ job, owner, tier, maker, status: {} }, !view.away.includes("review"))); setCopied("yes"); } catch { setCopied("no"); }
  };

  return (
    <section id="plan" className="plan-your-own scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--wall)] px-5 py-16 text-[var(--ink)] sm:px-8 lg:py-24">
      <h2 className="f6-big max-w-[14ch] text-[clamp(3.2rem,7.6vw,8rem)]">{words.title}</h2>
      <p className="mt-5 max-w-[54ch] text-xl">{words.intro}</p>
      <div className="plan-your-own-body mt-10 grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="plan-your-own-form min-w-0">
          <label className="text-lg font-semibold">{words.ask}<input value={plan.ask} maxLength={300} onChange={(event) => keep({ ...plan, ask: event.target.value })} className={cn(box, "mt-1 text-xl font-normal")} /></label>
          <ol className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4">
            {parts.map((part, i) => (
              <li key={part.id} className="border-[3px] border-[var(--ink)] bg-white p-4 text-[var(--ink)]">
                <div className="plan-your-own-part flex items-center gap-3">
                  <span className="f6-big w-6 shrink-0 text-4xl">{i + 1}</span>
                  <input aria-label={`${words.name} ${i + 1}`} value={part.title} maxLength={60} placeholder={words.name} onChange={(event) => change(part.id, { title: event.target.value })} className="min-w-0 flex-1 border-b-[3px] border-dashed border-[var(--ink)]/50 bg-transparent py-1 text-xl font-semibold placeholder:font-normal placeholder:text-[#5d6078] focus:border-solid" />
                  <button type="button" aria-label={`${words.remove} ${i + 1}`} disabled={parts.length === 1} onClick={() => keep({ ...plan, parts: parts.filter((other) => other !== part).map((other) => ({ ...other, needs: other.needs.filter((id) => id !== part.id) })) })} className="grid size-11 shrink-0 place-items-center enabled:hover:bg-[var(--ink)] enabled:hover:text-white disabled:opacity-30"><Trash2 size={19} /></button>
                </div>
                <div className="plan-your-own-fields mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_9rem]">
                  <label className="text-base font-semibold">{words.goal}<input value={part.goal} maxLength={140} placeholder={words.goalHint} onChange={(event) => change(part.id, { goal: event.target.value })} className={cn(box, "mt-1 font-normal")} /></label>
                  <label className="text-base font-semibold">{words.who}<select value={part.kind} onChange={(event) => change(part.id, { kind: event.target.value as Kind })} className={cn(box, "mt-1 cursor-pointer px-2 font-normal")}>{KINDS.map((kind) => <option key={kind} value={kind}>{words.kinds[kind]} ({who(kind)})</option>)}</select></label>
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
              </li>
            ))}
          </ol>
          {parts.length < OWN_LIMIT ? <button type="button" onClick={() => keep({ ...plan, parts: [...parts, { id: fresh(), title: "", goal: "", kind: "make", type: "text", needs: [] }] })} className="f6-key plain mt-5 flex items-center gap-2 px-4 py-1.5"><Plus size={18} />{words.add}</button> : <p className="mt-5 font-semibold">{words.full}</p>}
        </div>

        <aside aria-label={words.coach} className="plan-your-own-coach border-[3px] border-[var(--ink)] bg-[var(--t0)] p-5 text-white xl:sticky xl:top-24">
          <h3 className="f6-big text-4xl">{words.coach}</h3>
          <ul aria-live="polite" className="mt-3 grid gap-3 text-[17px] leading-snug">
            {tips.length ? tips.map((tip) => <li key={tip.id} className="flex gap-2.5"><TriangleAlert size={20} aria-hidden className={cn("mt-0.5 shrink-0", tip.bad ? "text-[#ff8d85]" : "text-[#ffdc5e]")} />{tip.text}</li>) : <li className="flex gap-2.5"><Check size={20} aria-hidden className="mt-0.5 shrink-0 text-[#7be3a2]" />{words.fine}</li>}
          </ul>
          <dl className="mt-5 grid gap-3 border-t-2 border-[var(--t2)] pt-4">
            {([[words.one, single], [words.team, day.total]] as const).map(([label, n]) => <div className="plan-your-own-count" key={label}><div className="plan-your-own-steps flex justify-between gap-3"><dt>{label}</dt><dd className="font-semibold">{words.steps(n)}</dd></div><div aria-hidden className="plan-your-own-bar mt-1 h-3 bg-[var(--t2)]"><i className="block h-full" style={{ width: `${(n / span) * 100}%`, background: label === words.one ? PAINT.check : "var(--hot2)" }} /></div></div>)}
          </dl>
          <div className="plan-your-own-buttons mt-6 grid gap-3">
            <button type="button" disabled={!ready} onClick={run} className="flex items-center justify-center gap-2 bg-[var(--hot2)] px-4 py-2.5 text-lg font-semibold text-[var(--ink)] enabled:hover:bg-white disabled:opacity-50"><Play size={19} />{words.run}</button>
            <SharePlan view={view} plan={plan} disabled={!ready} className="bg-white text-lg text-[var(--ink)] enabled:hover:bg-[var(--cool)]" />
            <button type="button" disabled={!ready} onClick={() => void copy()} className="flex items-center justify-center gap-2 border-2 border-[var(--t4)] px-4 py-2 font-semibold enabled:hover:bg-white enabled:hover:text-[var(--ink)] disabled:opacity-50"><Copy size={17} />{words.copy}</button>
            {aside ? <button type="button" onClick={() => { const mine = swapBack(); if (mine) keep(mine); setAside(hasAside()); }} className="flex items-center justify-center gap-2 py-1 font-semibold underline decoration-2 underline-offset-4 hover:no-underline"><Undo2 size={17} />{words.share.back}</button> : null}
            <button type="button" onClick={() => keep(words.sample)} className="flex items-center justify-center gap-2 py-1 text-[var(--t4)] hover:text-white"><X size={16} />{words.reset}</button>
            <p role="status" className="text-base">{copied === "yes" ? lesson(lang).copied : copied === "no" ? lesson(lang).copyFailed : view.live ? words.live : words.script}</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
