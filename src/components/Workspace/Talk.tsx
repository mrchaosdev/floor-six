import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { isStuck, type Director, type Plan, type View } from "@/team/director";
import { workspace } from "@/content/workspace";
import { person } from "@/team/staff";
import { Name } from "./Name";
import { Scroll } from "./Scroll";

/** The talk with the lead, board and all. */
export function Talk({ director, view }: { director: Director; view: View }) {
  const { look } = view;
  const { ui } = look;

  const board = (plan: Plan) => (
    <ul className="mt-2 grid gap-1.5">
      {plan.job.tasks.map((task) => {
        const now = plan.status[task.id];
        const stuck = plan === view.plan && isStuck(view, task.id);
        return (
          <li key={task.id} className="border-l-[3px] pl-2" style={{ borderColor: person(plan.owner[task.id]).ink }}>
            <span className="flex justify-between gap-2"><Name id={plan.owner[task.id]} /><span className={cn("flex items-center gap-1", stuck && "text-[#ffdc5e]")}>{now === "done" ? <Check aria-hidden size={14} /> : null}{stuck ? workspace(look).stuck : ui.status[now]}</span></span>
            <span className="block text-white">{task.title}</span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div onPointerDown={() => { director.auto = false; }} className="talk flex min-h-0 flex-1 flex-col">
      <Scroll mark={`${view.chat.length}${view.phase}`} label={`${ui.chat} ${person("lead").name}`} className="flex flex-col gap-3 px-3 py-2.5">
        {view.chat.map((item, i) => item.from === "you" ? (
          <p key={item.id} className="ml-8 shrink-0 self-end bg-[var(--hot)] px-2.5 py-1 font-medium text-[var(--on-hot)] [overflow-wrap:anywhere]">{item.text}</p>
        ) : (
          <div key={item.id} className="talk-line shrink-0">{view.chat[i - 1]?.from === "lead" ? null : <Name id="lead" />}<p>{item.text}</p>{item.plan ? board(item.plan) : null}</div>
        ))}
      </Scroll>
    </div>
  );
}
