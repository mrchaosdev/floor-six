import { Check, Hammer, Hourglass, Minus, Moon, Search, TriangleAlert, Undo2, type LucideIcon } from "lucide-react";
import { lesson } from "@/content/lesson";
import { workspace } from "@/content/workspace";
import { FINAL, type Director, type View } from "@/team/director";
import { STAFF, person, type Role } from "@/team/staff";
import { Portrait } from "../Portrait";
import { Name } from "./Name";

type Now = { icon: LucideIcon; state: string; doing: string; done?: number };

/** What one person is up to: the state in a few words, always with its own sign, and the thing they are on. */
function now(id: Role, director: Director, view: View): Now {
  const { look, plan, phase } = view;
  const { status } = look.ui;
  const words = workspace(look);
  const actor = director.actor(id);
  if (view.away.includes(id)) return { icon: Moon, state: words.off, doing: "" };
  const stuck = view.stuck.find((item) => item.who === id);
  if (stuck) return { icon: TriangleAlert, state: lesson(look.lang).stuck.label, doing: stuck.reason };
  const fixing = actor.mood === "fixing";
  if (actor.busy) return { icon: fixing ? Undo2 : id === "review" ? Search : Hammer, state: fixing ? status.fixing : status.doing, doing: actor.busy, done: actor.done };
  if (fixing) return { icon: Undo2, state: status.fixing, doing: "" };
  // Nobody waits for themselves, so with no name it is the queue at the checker.
  if (actor.mood === "waiting") return { icon: Hourglass, state: words.waitsFor(actor.waitsFor || person("review").name), doing: "" };
  if (!plan) return phase === "planning" && id === "lead" ? { icon: Hammer, state: status.doing, doing: words.splitting } : { icon: Minus, state: words.free, doing: look.people[id].job };
  if (id === "lead") {
    if (phase === "asking") return { icon: Hourglass, state: words.yourYes, doing: "" };
    if (phase === "done") return { icon: Check, state: status.done, doing: words.handed };
    if (phase === "merging") return { icon: Hammer, state: status.doing, doing: look.said.merging };
  }
  const own = plan.job.tasks.filter((task) => plan.owner[task.id] === id);
  const at = (wanted: string) => own.find((task) => plan.status[task.id] === wanted);
  const checking = at("checking");
  if (checking) return { icon: Search, state: status.checking, doing: checking.title };
  const back = at("fixing");
  if (back) return { icon: Undo2, state: status.fixing, doing: back.title };
  const waiting = at("waiting");
  if (waiting) return { icon: Hourglass, state: words.waitsFor([...new Set(waiting.needs.map((need) => person(plan.owner[need]).name))].join(", ")), doing: waiting.title };
  const doing = at("doing");
  if (doing) return { icon: Hammer, state: status.doing, doing: doing.title };
  if (own.length && own.every((task) => plan.status[task.id] === "done")) return { icon: Check, state: status.done, doing: own.map((task) => task.title).join(", ") };
  if (id === "review") return plan.status[FINAL] === "done" ? { icon: Check, state: status.done, doing: "" } : { icon: Minus, state: words.standby, doing: look.people.review.job };
  if (!own.length) return id === "lead" ? { icon: Hourglass, state: words.teamWait, doing: "" } : { icon: Minus, state: words.free, doing: look.people[id].job };
  return { icon: Minus, state: words.notYet, doing: own[0].title };
}

/** Progress at a glance. Pick someone to follow them. */
export function Team({ director, view, followed, onPick }: { director: Director; view: View; followed: Role | null; onPick: (id: Role) => void }) {
  // Before there is a job a card has nothing to open.
  const idle = !view.plan;
  return (
    <ul aria-label={workspace(view.look).team} className="f6-dark grid grid-cols-2 gap-1.5 border-t-[3px] border-[var(--ink)] bg-[var(--t1)] p-1.5 text-[var(--t4)] [grid-area:team] sm:grid-cols-3 xl:grid-cols-6">
      {STAFF.map(({ id }) => {
        const { icon: Icon, state, doing, done } = now(id, director, view);
        return (
          <li key={id} className="min-w-0">
            <button type="button" disabled={view.away.includes(id)} aria-disabled={idle || undefined} aria-pressed={followed === id} onClick={() => { if (!idle) onPick(id); }} title={[state, doing].filter(Boolean).join(". ")} className="flex h-full w-full flex-col border-2 border-[var(--t2)] bg-[var(--t0)] px-1.5 py-1 text-left text-[14px] leading-[1.3] enabled:hover:border-[var(--t4)] aria-disabled:cursor-default aria-disabled:hover:border-[var(--t2)] disabled:border-dashed aria-pressed:border-white aria-pressed:bg-[var(--t5)]">
              <span className="flex min-w-0 items-center gap-1.5"><Portrait id={id} size={2} off={view.away.includes(id)} /><span className="line-clamp-2 min-w-0 text-[15px] leading-4 [overflow-wrap:anywhere] [&>b]:whitespace-normal"><Name id={id} /></span></span>
              {/* Two lines for both. A long wait takes them both, so the card never grows and the room keeps its size. */}
              <span className="mt-0.5 block h-[2.6em] w-full overflow-hidden">
                <span className="line-clamp-2 font-semibold text-white [overflow-wrap:anywhere]"><Icon aria-hidden size={14} strokeWidth={3} className="mr-1 inline align-[-2px]" />{state}</span>
                <span className="block truncate">{doing}</span>
              </span>
              <span aria-hidden className={done === undefined ? "invisible mt-0.5 block h-1.5 w-full" : "mt-0.5 block h-1.5 w-full bg-[var(--t2)]"}><i className="block h-full origin-left" style={{ background: person(id).ink, transform: `scaleX(${done ?? 0})` }} /></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
