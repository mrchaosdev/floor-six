import { useState } from "react";
import { House } from "lucide-react";
import { cn } from "@/lib/cn";
import { toggle } from "@/dev/crew";
import { useDesk } from "@/dev/desk";
import { faceOf } from "@/dev/faces";
import type { Mate, Skill } from "@/dev/wire";
import { CARRIED, DevGear, DevName, DevShed, DevSkill, DevTold, isGoing, useTeam } from "../DevField";
import { Portrait } from "../Portrait";

/** The whole team at once, the same one that stands in the field: a card for everybody, with their model and their skills. */
export function DevTeam() {
  const { book, words, link, crew: { crew, change } } = useDesk();
  const { crew: say, agents } = words;
  const { skills, stays, fire } = useTeam();
  const [skill, setSkill] = useState<Skill | null>(null);
  const [told, setTold] = useState<Mate | null>(null);
  /** Over whom a tool is held right now. */
  const [aimed, setAimed] = useState<string | null>(null);
  const busy = isGoing(book) && !["planning", "approval"].includes(book.job.state);
  return (
    <main className="dev-team flex min-h-0 flex-1 flex-col">
      <div className="dev-team-head flex flex-none flex-wrap items-center gap-x-6 gap-y-2 border-b px-4 py-3">
        <h2 className="text-[20px] font-semibold text-white">{say.team(crew?.mates.length ?? 0)}</h2>
        <p className={cn("min-w-0 flex-1 basis-80", busy && !link.demo ? "text-[var(--sun)]" : "text-[var(--dim)]")}>{link.demo ? say.demo : busy ? say.later : say.hireWhat}</p>
        <div className="dev-team-tools max-w-full"><DevShed skills={skills} onOpen={setSkill} /></div>
      </div>
      <ul className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(min(21rem,100%),1fr))] content-start gap-3 overflow-y-auto p-4">
        {crew?.mates.map((mate) => {
          const why = mate.role === "coder" ? stays(mate.id) : null;
          return (
            <li
              key={mate.id} data-mate={mate.id} className={cn("grid content-start gap-3 border bg-[var(--t1)] p-3", aimed === mate.id && "border-[var(--sun)] bg-[#4d3c14]")}
              onDragOver={(event) => { if (event.dataTransfer.types.includes(CARRIED)) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setAimed(mate.id); } }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setAimed(null); }}
              onDrop={(event) => { event.preventDefault(); setAimed(null); const found = skills.find(({ id }) => id === event.dataTransfer.getData(CARRIED)); if (found && !mate.skills.includes(found.id)) change((old) => toggle(old, mate.id, found)); }}
            >
              <div className="dev-team-who flex items-center gap-3">
                <Portrait id={faceOf(mate)} size={2.5} />
                <div className="dev-team-name min-w-0 flex-1"><DevName mate={mate} /><p className="mt-0.5">{agents.roles[mate.role]}</p></div>
                {mate.role === "coder" ? <button type="button" disabled={why !== null} title={why ?? undefined} onClick={() => void fire(mate.id, mate.name)} className="soft whitespace-nowrap hover:text-[var(--red)]!"><House size={13} aria-hidden />{say.fire}</button> : null}
              </div>
              {why ? <p className="text-[12px] text-[var(--sun)]">{why}</p> : null}
              <DevGear mate={mate} skills={skills} onTold={() => setTold(mate)} />
            </li>
          );
        })}
      </ul>
      {skill ? <DevSkill key={skill.id} skill={skill} onOpen={setSkill} onClose={() => setSkill(null)} /> : null}
      {told ? <DevTold mate={told} skills={told.skills.flatMap((id) => skills.find((one) => one.id === id) ?? [])} onClose={() => setTold(null)} /> : null}
    </main>
  );
}
