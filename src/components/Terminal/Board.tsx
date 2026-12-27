import { FINAL, isStuck, type Director, type Plan, type Status, type View } from "@/team/director";
import { modelId } from "@/team/cost";
import { lesson } from "@/content/lesson";
import type { Role } from "@/team/staff";
import { ModelPick } from "../ModelPick";
import { MARK } from "./mark";
import { Name } from "./Name";

/** T1, T2 and so on, in the order the lead wrote them down. */
const code = (plan: Plan, id: string) => `T${plan.job.tasks.findIndex((task) => task.id === id) + 1}`;

/** Who does what, with which model, and when it counts as done. Waits for your yes. */
export function Board({ director, view, plan, spin }: { director: Director; view: View; plan: Plan; spin: string }) {
  const { ui } = view.look;
  const checked = !view.away.includes("review");
  const mark = (status: Status) => <span aria-hidden className="whitespace-pre">{MARK[status] || `[${spin}]`}</span>;
  const fixed = (label: string, who: Role, goal: string, status: Status, waits: string) => (
    <tr key={label} className="border-t border-[var(--t2)]">
      <td>{mark(status)}</td><td className="text-white">{label}</td><td><Name id={who} /></td><td className="whitespace-nowrap">{modelId(director.model(who))}</td><td>{waits}</td><td>{goal}</td>
    </tr>
  );
  const all = Object.values(plan.status);
  const started = all.some((status) => status !== "todo" && status !== "waiting");
  const parts = plan.job.tasks.map((task) => plan.status[task.id]);
  const partsDone = parts.every((status) => status === "done");
  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[46rem] text-[15px] [&_td]:py-[.42rem] [&_td]:pr-4 [&_td:first-child]:pl-4 [&_th]:py-2 [&_th]:pr-4 [&_th]:text-left [&_th]:font-medium">
        <thead><tr>{ui.head.map((label, i) => <th key={i} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          {plan.job.tasks.map((task) => {
            const status = plan.status[task.id];
            const free = status === "todo" || status === "waiting" || director.held(task.id);
            return (
              <tr key={task.id} className="border-t border-[var(--t2)]">
                <td className="whitespace-nowrap">{isStuck(view, task.id) ? <span className="text-[#ffdc5e]">{lesson(view.look.lang).stuck.label}</span> : mark(status)} {code(plan, task.id)}</td>
                <td className="text-white">{task.title}{task.sources?.length ? <span className="text-[var(--t4)]"> (api: {task.sources.join(", ")})</span> : null}</td>
                <td><Name id={plan.owner[task.id]} /></td>
                <td>
                  <ModelPick view={view} label={`${ui.model}: ${task.title}`} value={{ tier: plan.tier[task.id], maker: plan.maker[task.id] }} top={view.models.lead} disabled={!free} onPick={(tier, maker) => director.setTier(task.id, tier, maker)}
                    className="border-2 border-[var(--t3)] bg-[var(--t0)] px-1.5 py-0.5 text-white enabled:cursor-pointer enabled:hover:border-white disabled:appearance-none disabled:border-transparent" />
                </td>
                <td>{task.needs.map((id) => code(plan, id)).join(", ")}</td><td>{task.goal}</td>
              </tr>
            );
          })}
          {checked ? fixed(ui.check, "review", ui.checkGoal, partsDone ? "done" : parts.includes("checking") ? "checking" : "todo", ui.every) : null}
          {fixed(ui.merge, "lead", ui.mergeGoal, plan.status[FINAL] === "checking" ? "done" : plan.status[FINAL], ui.check)}
          {checked ? fixed(ui.last, "review", ui.lastGoal, plan.status[FINAL] === "checking" || plan.status[FINAL] === "done" ? plan.status[FINAL] : "todo", ui.merge) : null}
        </tbody>
      </table>
      <div className="flex flex-wrap items-start gap-x-8 gap-y-3 border-t border-[var(--t2)] px-4 pt-3 pb-16 text-[15px]">
        {plan.job.assumed.length ? <p className="max-w-[70ch] min-w-0 flex-1 basis-72"><span className="text-white">{ui.assumed}:</span> {plan.job.assumed.join(". ")}.</p> : null}
        {view.phase === "asking" && !started ? <button type="button" onClick={() => director.approve()} className="bg-[var(--hot)] px-5 py-1.5 text-base font-semibold text-[var(--on-hot)] hover:bg-[var(--hot2)]">{ui.run}</button> : null}
      </div>
    </div>
  );
}
