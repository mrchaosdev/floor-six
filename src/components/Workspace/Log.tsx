import type { Director, View } from "@/team/director";
import { workspace } from "@/content/workspace";
import { STAFF, person, type Role } from "@/team/staff";
import { Scroll } from "./Scroll";
import { Entry } from "./Entry";

/** Every command, from everyone, in the order it happened. */
export function Log({ director, view, followed, onWatch, slim = false }: { director: Director; view: View; followed: Role | null; onWatch: (id: Role | null) => void; slim?: boolean }) {
  const { ui } = view.look;
  const lines = view.lines.filter((line) => !followed || line.who === followed || line.to === followed);
  return (
    <div className="log flex h-full min-h-0 flex-col bg-[var(--t1)]">
      {slim ? null : <div role="group" aria-label="Whose commands" className="log-people flex shrink-0 overflow-x-auto border-b-2 border-[var(--t2)] [scrollbar-width:none]">
        {[null, ...STAFF.map(({ id }) => id)].map((id) => {
          const gone = id !== null && !director.hired.has(id);
          return <button key={id ?? "all"} type="button" disabled={gone} aria-pressed={followed === id} onClick={() => onWatch(id)} className="min-h-11 min-w-11 shrink-0 px-3 font-medium whitespace-nowrap enabled:hover:bg-[var(--t5)] disabled:line-through disabled:opacity-60 aria-pressed:bg-[var(--t5)] lg:min-h-9" style={id ? { color: person(id).ink } : { color: "#fff" }}>{id ? person(id).name : ui.all}</button>;
        })}
      </div>}
      <Scroll key={followed ?? "all"} mark={view.lines.length} label={workspace(view.look).log} className={slim ? "px-3 py-2 text-[14px] leading-snug" : "px-3.5 py-2.5 text-[15px]"}>
        {lines.length ? lines.map((line) => <Entry key={line.id} line={line} sentBack={ui.status.fixing} />) : <p>{ui.idle}</p>}
      </Scroll>
    </div>
  );
}
