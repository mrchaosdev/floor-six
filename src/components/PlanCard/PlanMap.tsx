import { ArrowDown } from "lucide-react";
import { lesson } from "@/content/lesson";
import type { View } from "@/team/director";
import { toJob, type OwnPlan } from "@/team/own";
import { alone, schedule } from "@/team/schedule";
import { waves } from "@/team/share";
import { person } from "@/team/staff";
import { Portrait } from "../Portrait";

/** Who does what, from top to bottom. Whatever stands side by side happens at the same time. */
export function PlanMap({ view, plan }: { view: View; plan: OwnPlan }) {
  const { lang } = view.look;
  const { own, enough } = lesson(lang);
  const words = own.share;
  const { ask, tasks } = toJob(plan, lang);
  const groups = waves(plan);
  const team = schedule(plan.parts.map((part) => part.needs.map((id) => plan.parts.findIndex((other) => other.id === id))), 4).total;
  const single = alone(plan.parts.length);
  const verdict = plan.parts.length === 1 ? enough.single : groups.length === plan.parts.length ? enough.chain : single > team ? enough.faster(single - team) : enough.slower;
  const arrow = <ArrowDown aria-hidden size={26} strokeWidth={3} className="mx-auto my-1.5" />;
  return (
    <>
      <h2 className="f6-big text-[clamp(2.2rem,7vw,3.4rem)] [overflow-wrap:anywhere]">{ask}</h2>
      <ol className="mt-5">
        {groups.map((group, n) => (
          <li key={n}>
            {n ? arrow : null}
            <p className="mb-1.5 text-base font-semibold">{n ? words.then : words.first}{group.length > 1 ? `, ${words.together(group.length)}` : ""}</p>
            <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
              {group.map((i) => {
                const { who, title, goal } = tasks[i];
                const { type, needs } = plan.parts[i];
                return (
                  <li key={i} className="flex min-w-0 gap-3 border-[3px] border-[var(--ink)] p-3" style={{ borderTopColor: person(who).ink, borderTopWidth: 9 }}>
                    <Portrait id={who} size={3} />
                    <div className="plan-map-part min-w-0 leading-snug [overflow-wrap:anywhere]">
                      <p className="text-base">{person(who).name}, {own.types[type].toLowerCase()}</p>
                      <h3 className="text-lg font-semibold">{i + 1}. {title}</h3>
                      <p className="mt-1 text-base">{goal ? <>{own.goal}: {goal}</> : words.noGoal}</p>
                      {needs.length ? <p className="mt-1 text-base font-semibold">{own.waits} {needs.map((id) => plan.parts.findIndex((part) => part.id === id) + 1).join(", ")}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {arrow}
      <p className="flex items-center gap-3 border-[3px] border-dashed border-[var(--ink)] p-3 font-semibold"><Portrait id="lead" size={3} />{view.away.includes("review") ? words.unchecked : words.finish}</p>
      <p className="mt-5 text-xl font-semibold">{verdict}</p>
    </>
  );
}
