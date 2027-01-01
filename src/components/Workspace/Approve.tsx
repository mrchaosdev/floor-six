import { ArrowRight, Play } from "lucide-react";
import type { Director, Plan, View } from "@/team/director";
import { workspace } from "@/content/workspace";
import { person } from "@/team/staff";
import { capWords } from "@/content/cap";
import { forecast, roughly } from "@/team/cap";
import { Cap } from "../Cap";
import { Portrait } from "../Portrait";
import { Field } from "./Field";
import { useArrive } from "./useArrive";

/** The split, and the yes it waits for. Nothing else asks for attention while this is up. */
export function Approve({ director, view, plan, typed, onType, onSend, slim = false }: { director: Director; view: View; plan: Plan; typed: string; onType: (text: string) => void; onSend: (text: string) => void; /** Next to the talk, which already shows the split. */ slim?: boolean }) {
  const words = workspace(view.look);
  const heading = useArrive<HTMLHeadingElement>();
  const title = words.approve(person("lead").name, plan.job.tasks.length);
  const { lang } = view.look;
  const say = capWords(lang);
  const guess = view.live ? forecast(plan, view) : null;
  const cost = guess ? <p className="leading-snug" title={say.why}>{guess.unknown ? say.unknown : <b className="font-semibold">{say.guess(roughly(guess.low, lang), roughly(guess.high, lang), ...guess.calls)}</b>}</p> : null;
  if (slim) return (
    <section aria-label={title} className="approve-slim flex shrink-0 flex-col gap-2 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-3 pt-2.5 pb-2 font-['Bai_Jamjuree'] text-[17px] text-[var(--t0)]">
      <h2 ref={heading} tabIndex={-1} aria-live="polite" className="leading-snug font-semibold outline-none">{title}</h2>
      {cost}
      <button type="button" onClick={() => director.approve()} className="f6-key mb-1 flex min-h-[3.25rem] items-center justify-center gap-2 text-xl focus-visible:!outline-[var(--ink)]"><Play aria-hidden size={20} strokeWidth={3} />{words.ok}</button>
    </section>
  );
  return (
    <section aria-label={title} className="approve flex w-full flex-col gap-2.5 border-[3px] border-[var(--ink)] bg-[var(--soft)] p-3 text-[var(--t0)] lg:max-h-full lg:w-[40rem] lg:p-4 lg:overflow-y-auto lg:shadow-[0_8px_0_var(--ink)]">
      <h2 ref={heading} tabIndex={-1} aria-live="polite" className="outline-none text-xl leading-snug font-semibold">{title}</h2>
      <p className="line-clamp-2 border-l-4 border-[var(--hot)] pl-3 leading-snug [overflow-wrap:anywhere]">{plan.job.ask}</p>
      <ul className="grid gap-x-4 gap-y-1 lg:grid-cols-2">
        {plan.job.tasks.map((task) => (
          <li key={task.id} className="flex items-center gap-2 leading-tight">
            <Portrait id={plan.owner[task.id]} size={2} />
            <b className="shrink-0 font-semibold">{person(plan.owner[task.id]).name}</b>
            <ArrowRight aria-hidden size={18} className="shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{task.title}</span>
          </li>
        ))}
      </ul>
      {guess ? <div className="approve-money grid gap-1 border-t-2 border-[var(--ink)]/30 pt-2">{cost}<p className="text-[15px] leading-snug">{say.why}</p><Cap director={director} view={view} /></div> : null}
      <button type="button" onClick={() => director.approve()} className="f6-key mb-1 flex min-h-[3.25rem] shrink-0 items-center justify-center gap-2 text-xl"><Play aria-hidden size={20} strokeWidth={3} />{words.ok}</button>
      <Field lang={view.look.lang} value={typed} onChange={onType} onSend={() => onSend(typed)} label={words.orChange} send={words.send} />
    </section>
  );
}
