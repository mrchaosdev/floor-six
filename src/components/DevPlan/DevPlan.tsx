import { useMemo } from "react";
import { ArrowRight, Check, Trash2, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { money, useDesk } from "@/dev/desk";
import { callOf, inkOf } from "@/dev/faces";
import type { Plan, PlanPart } from "@/dev/wire";
import { approvePlan } from "./approve";

/** The parts in the order they can be done: everything in one wave goes on at the same time. */
export function waves(parts: PlanPart[]): PlanPart[][] {
  const left = [...parts], done = new Set<string>(), all: PlanPart[][] = [];
  const known = new Set(parts.map(({ id }) => id));
  while (left.length) {
    const now = left.filter(({ after }) => after.every((id) => done.has(id) || !known.has(id)));
    // Parts that wait for each other would wait for ever; they are shown all the same.
    const wave = now.length ? now : [...left];
    for (const part of wave) { left.splice(left.indexOf(part), 1); done.add(part.id); }
    all.push(wave);
  }
  return all;
}

/** What will be done, by whom and in which files. Every word can be changed until it is approved. */
export function DevPlan() {
  const desk = useDesk();
  const { book, words, lang, draft, setDraft } = desk;
  const { plan: say } = words;
  const plan = draft ?? book?.plan ?? null;
  const rows = useMemo(() => waves(plan?.parts ?? []), [plan]);
  if (!plan || !book) return <p className="grid h-full place-items-center p-4 text-[var(--dim)]">{say.none}</p>;
  const open = book.job.state === "approval";
  const change = (id: string, next: Partial<PlanPart>) => setDraft({ ...plan, parts: plan.parts.map((part) => (part.id === id ? { ...part, ...next } : part)) });
  const drop = (id: string) => setDraft({ ...plan, parts: plan.parts.filter((part) => part.id !== id).map((part) => ({ ...part, after: part.after.filter((one) => one !== id) })) } satisfies Plan);
  // Until the yes, whoever is in the team now can take a part.
  const mates = open ? desk.crew.crew?.mates.filter(({ role }) => role !== "lead") ?? [] : [];
  const people = book.agents.some(({ role }) => role !== "lead") ? book.agents : [];
  const ids = [...new Set([...book.plan!.parts.map(({ agent }) => agent), ...people.map(({ id }) => id), ...mates.map(({ id }) => id)])];
  const nameOf = (id: string) => callOf(id, people);
  const inkFor = (id: string) => inkOf(people.find((agent) => agent.id === id) ?? { id, role: "coder" });
  const total = plan.parts.every(({ estimate }) => estimate !== null) ? plan.parts.reduce((sum, { estimate }) => sum + estimate!, 0) : null;

  return (
    <div className="dev-plan flex h-full min-h-0 flex-col">
      <div className="dev-plan-top flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2">
        <p className="min-w-0 flex-1 basis-72 text-[14px] text-white">{plan.why}</p>
        <span className="text-[var(--dim)]">{say.version(plan.version)} {total === null ? null : <> · {say.estimate} {money(total, lang)}</>}</span>
        {draft ? <button type="button" onClick={() => setDraft(null)} className="soft"><Undo2 size={13} aria-hidden />{say.back}</button> : null}
        {open ? <button type="button" disabled={!plan.parts.length} onClick={() => void approvePlan(desk)} className="key"><Check size={14} aria-hidden />{words.you.approve}</button> : null}
      </div>
      <div tabIndex={0} role="group" aria-label={words.plan.title} className="dev-plan-waves flex min-h-0 flex-1 gap-0 overflow-auto p-4 max-lg:flex-col max-lg:gap-3">
        {plan.parts.length ? null : <p className="text-[var(--red)]">{say.nothing}</p>}
        {rows.map((wave, n) => (
          <div key={n} className="dev-plan-wave flex min-w-0 flex-1 gap-2 lg:min-w-[17rem]">
            {n ? <ArrowRight aria-hidden size={18} className="mx-1 mt-16 shrink-0 text-[var(--dim)] max-lg:hidden" /> : null}
            <div className="dev-plan-column min-w-0 flex-1">
              <p className="mb-1.5 text-[12px] font-medium text-[var(--dim)]">{n ? say.then(wave.length) : say.together(wave.length)}</p>
              <ul className={cn("grid gap-2", wave.length > 1 && "2xl:grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))]")}>
                {wave.map((part) => {
                  const agent = book.agents.find((one) => one.part === part.id && one.role !== "lead");
                  return (
                    <li key={part.id} className="border border-l-[3px] bg-[var(--t1)] p-3" style={{ borderLeftColor: inkFor(part.agent) }}>
                      <div className="dev-plan-title flex items-center gap-2">
                        {open ? <Words value={part.title} label={say.name} onChange={(title) => change(part.id, { title })} className="flex-1 font-semibold text-white" /> : <b className="flex-1 font-semibold text-white">{part.title}</b>}
                        {part.estimate === null ? null : <span className="text-[12px] text-[var(--dim)] tabular-nums">{money(part.estimate, lang)}</span>}
                        {open ? <button type="button" onClick={() => drop(part.id)} title={say.remove(part.title)} aria-label={say.remove(part.title)} className="icon hover:text-[var(--red)]"><Trash2 size={13} /></button> : <span className="text-[12px]">{agent ? words.agents.states[agent.state] : ""}</span>}
                      </div>
                      {open ? <Words value={part.brief} label={say.brief} onChange={(brief) => change(part.id, { brief })} className="mt-1 w-full" /> : <p className="mt-1">{part.brief}</p>}
                      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 [&_dt]:text-[12px] [&_dt]:text-[var(--dim)]">
                        <dt>{say.who}</dt><dd>{open ? <select value={part.agent} aria-label={say.who} onChange={(event) => change(part.id, { agent: event.target.value })} className="-mx-1 bg-[var(--t1)] px-1 py-0.5 font-semibold hover:bg-[var(--t5)]" style={{ color: inkFor(part.agent) }}>{ids.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}</select> : <b className="font-semibold" style={{ color: inkFor(part.agent) }}>{nameOf(part.agent)}</b>}</dd>
                        <dt>{say.files}</dt><dd className="code text-[12px] break-all">{open ? <Words value={part.files.join(", ")} label={say.files} hint={say.noFiles} onChange={(text) => change(part.id, { files: text.split(",").map((one) => one.trim()).filter(Boolean) })} className="w-full" /> : part.files.join(", ") || say.noFiles}</dd>
                        <dt>{say.done}</dt><dd>{open ? <Words value={part.done} label={say.done} onChange={(done) => change(part.id, { done })} className="w-full" /> : part.done}</dd>
                      </dl>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Reads as text and can be typed in. It grows with what is in it, and is only taken over when you leave it. */
function Words({ value, label, hint, onChange, className }: { value: string; label: string; hint?: string; onChange: (text: string) => void; className?: string }) {
  return <textarea key={value} defaultValue={value} aria-label={label} title={label} placeholder={hint} rows={1} spellCheck={false} onBlur={(event) => { const text = event.target.value.replace(/\s*\n\s*/g, " ").trim(); if (text !== value) onChange(text); }} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur(); } }} className={cn("-mx-1 block min-w-0 resize-none bg-transparent px-1 [field-sizing:content] hover:bg-[var(--t5)] focus:bg-[var(--t5)] focus:text-white", className)} />;
}
