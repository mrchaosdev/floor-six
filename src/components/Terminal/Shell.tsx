import type { Director, View } from "@/team/director";
import { STAFF, person, type Role } from "@/team/staff";
import { Name } from "./Name";
import { Scroll } from "./Scroll";
import { Entry } from "./Entry";

/** Every command, from everyone, in the order it happened. */
export function Shell({ director, view, followed, onWatch, spin }: { director: Director; view: View; followed: Role | null; onWatch: (id: Role | null) => void; spin: string }) {
  const { ui } = view.look;
  const lines = view.lines.filter((line) => !followed || line.who === followed || line.to === followed);
  const working = director.actors.filter((actor) => actor.busy && (!followed || actor.id === followed));
  return (
    <section aria-label="Terminal" className="flex h-[20rem] min-h-0 min-w-0 flex-none flex-col md:flex-1 border-t-2 border-[var(--t2)] bg-[var(--t1)] md:h-auto md:border-t-0 md:border-l-2">
      <div role="group" aria-label="Whose commands" className="flex shrink-0 overflow-x-auto border-b-2 border-[var(--t2)] [scrollbar-width:none]">
        {[null, ...STAFF.map(({ id }) => id)].map((id) => {
          const gone = id !== null && view.away.includes(id);
          return <button key={id ?? "all"} type="button" disabled={gone} aria-pressed={followed === id} onClick={() => onWatch(id)} className="shrink-0 px-[.55rem] py-2 font-medium whitespace-nowrap enabled:hover:bg-[var(--t5)] disabled:line-through disabled:opacity-60 aria-pressed:bg-[var(--t5)]" style={id ? { color: person(id).ink } : { color: "#fff" }}>{id ? person(id).name : ui.all}</button>;
        })}
      </div>
      <Scroll key={followed ?? "all"} mark={view.lines.length} label="Terminal" className="px-3.5 py-2.5 text-[15px]">
        {lines.length ? lines.map((line) => <Entry key={line.id} line={line} sentBack={ui.status.fixing} />) : <p>{ui.idle}</p>}
      </Scroll>
      {working.length ? (
        <ul className="shrink-0 border-t-2 border-[var(--t2)] px-3.5 py-2 text-[15px]">
          {working.map((actor) => (
            <li key={actor.id} className="flex items-center gap-2 whitespace-nowrap">
              <span aria-hidden className="whitespace-pre" style={{ color: person(actor.id).ink }}>{spin}</span><span className="w-[var(--who)] shrink-0"><Name id={actor.id} /></span>
              <span className="min-w-0 truncate">{actor.busy}</span>
              <span className="ml-auto block h-2 w-16 shrink-0 bg-[var(--t2)]"><i className="block h-full origin-left" style={{ background: person(actor.id).ink, transform: `scaleX(${actor.done})` }} /></span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
