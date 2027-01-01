import type { CSSProperties } from "react";
import { Check, Hammer, Hourglass, Minus, Moon, Search, TriangleAlert, Undo2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { workspace } from "@/content/workspace";
import { FINAL, type Director, type View } from "@/team/director";
import { STAFF, person, type Role } from "@/team/staff";
import { Portrait } from "../Portrait";
import { Name } from "./Name";

type Now = { icon: LucideIcon; state: string; done?: number };

/** What one person is up to, in everyday words and always with its own sign. */
function now(id: Role, director: Director, view: View): Now {
  const { plan, phase } = view;
  const words = workspace(view.look);
  const checker = person("review").name;
  const actor = director.actor(id);
  if (view.away.includes(id)) return { icon: Moon, state: words.off };
  if (view.stuck.some((item) => item.who === id)) return { icon: TriangleAlert, state: words.stuck };
  const fixing = actor.mood === "fixing";
  if (actor.busy) return { icon: fixing ? Undo2 : id === "review" ? Search : Hammer, state: fixing ? words.fixing : id === "lead" && phase === "planning" ? words.splitting : words.working, done: actor.done };
  if (fixing) return { icon: Undo2, state: words.fixing };
  // Nobody waits for themselves, so with no name it is the queue at the checker.
  if (actor.mood === "waiting") return { icon: Hourglass, state: actor.waitsFor ? words.waitsFor(actor.waitsFor) : words.queued(checker) };
  if (!plan) return phase === "planning" && id === "lead" ? { icon: Hammer, state: words.splitting } : { icon: Minus, state: words.free };
  if (id === "lead") {
    if (phase === "asking") return { icon: Hourglass, state: words.yourYes };
    if (phase === "done") return { icon: Check, state: words.handed };
    if (phase === "merging") return { icon: Hammer, state: words.working };
  }
  const own = plan.job.tasks.filter((task) => plan.owner[task.id] === id);
  const at = (wanted: string) => own.find((task) => plan.status[task.id] === wanted);
  if (at("checking")) return { icon: Search, state: words.checking(checker) };
  if (at("fixing")) return { icon: Undo2, state: words.fixing };
  const waiting = at("waiting");
  if (waiting) return { icon: Hourglass, state: words.waitsFor([...new Set(waiting.needs.map((need) => person(plan.owner[need]).name))].join(", ")) };
  if (at("doing")) return { icon: Hammer, state: words.working };
  if (own.length && own.every((task) => plan.status[task.id] === "done")) return { icon: Check, state: words.done };
  if (id === "review") return plan.status[FINAL] === "done" ? { icon: Check, state: words.done } : { icon: Minus, state: words.standby };
  if (!own.length) return id === "lead" ? { icon: Hourglass, state: words.teamWait } : { icon: Minus, state: words.free };
  return { icon: Minus, state: words.notYet };
}

/** One line each, for beside the log. Whoever has nothing going on is only a name. */
function Line({ id, director, view }: { id: Role; director: Director; view: View }) {
  const { icon: Icon, state, done } = now(id, director, view);
  return (
    <>
      <Portrait id={id} size={1.5} off={view.away.includes(id)} />
      <span className="shrink-0"><Name id={id} /></span>
      <span className={cn("ml-auto min-w-0 truncate text-white @max-md:sr-only", Icon === Minus && "sr-only")}>{state}</span>
      {Icon === Minus ? null : <Icon aria-hidden size={14} strokeWidth={3} className="shrink-0 text-white @max-md:ml-auto" />}
      {done === undefined ? null : <i aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left" style={{ background: person(id).ink, transform: `scaleX(${done})` }} />}
    </>
  );
}

/** Progress at a glance. Pick someone to follow them and see what they were given. */
export function Team({ director, view, followed, onPick, slim = false, beside = false }: { director: Director; view: View; followed: Role | null; onPick: (id: Role) => void; /** Beside the room instead of under it. */ slim?: boolean; /** On a tablet the room leaves space next to it. */ beside?: boolean }) {
  // Before there is a split a card has nothing to open.
  const idle = !view.plan;
  if (slim) return (
    <ul aria-label={workspace(view.look).team} style={{ "--people": STAFF.length } as CSSProperties} className="team-slim f6-dark grid shrink-0 grid-cols-2 gap-px bg-[var(--t1)] font-['Bai_Jamjuree'] text-[15px] text-[var(--t4)] @md:w-[15rem] @md:grid-cols-1 @md:grid-rows-[repeat(var(--people),minmax(0,1fr))] @md:border-r-2 @md:border-[var(--t2)]">
      {STAFF.map(({ id }) => (
        <li key={id} className="min-w-0">
          <button type="button" disabled={view.away.includes(id)} aria-disabled={idle || undefined} aria-pressed={followed === id} onClick={() => { if (!idle) onPick(id); }} title={`${person(id).name}: ${now(id, director, view).state}`}
            className="relative flex h-full min-h-9 w-full items-center gap-2 overflow-hidden bg-[var(--t0)] px-2 text-left enabled:hover:bg-[var(--t5)] disabled:opacity-60 aria-disabled:cursor-default aria-disabled:hover:bg-[var(--t0)] aria-pressed:bg-[var(--t5)]">
            <Line id={id} director={director} view={view} />
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <ul aria-label={workspace(view.look).team} className={cn("team f6-dark grid shrink-0 grid-cols-2 gap-1 bg-[var(--t1)] p-1 text-[var(--t4)] sm:grid-cols-3", beside && "md:!col-span-1 md:grid-cols-2")}>
      {STAFF.map(({ id }) => {
        const { icon: Icon, state, done } = now(id, director, view);
        return (
          <li key={id} className="min-w-0">
            <button type="button" disabled={view.away.includes(id)} aria-disabled={idle || undefined} aria-pressed={followed === id} onClick={() => { if (!idle) onPick(id); }} title={`${person(id).name}: ${state}`}
              className="flex h-full min-h-16 w-full items-center gap-2 overflow-hidden bg-[var(--t0)] px-1.5 text-left leading-5 enabled:hover:bg-[var(--t5)] disabled:opacity-60 aria-disabled:cursor-default aria-disabled:hover:bg-[var(--t0)] aria-pressed:bg-[var(--t5)]">
              <Portrait id={id} size={2} off={view.away.includes(id)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate [&>b]:whitespace-nowrap"><Name id={id} /></span>
                <span className="line-clamp-2 text-white [overflow-wrap:anywhere]"><Icon aria-hidden size={15} strokeWidth={3} className="mr-1 inline align-[-2px]" />{state}</span>
                {done === undefined ? null : <span aria-hidden className="block h-1 w-full bg-[var(--t2)]"><i className="block h-full origin-left" style={{ background: person(id).ink, transform: `scaleX(${done})` }} /></span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
