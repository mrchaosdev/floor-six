import { Plus, UserPlus } from "lucide-react";
import { MOST_CODERS, freeId, hire } from "@/dev/crew";
import { useDesk } from "@/dev/desk";
import type { Skill } from "@/dev/wire";
import { NEW_NAMES } from "@/content/dev-crew";
import { DevItem } from "./DevItem";

export const CARRIED = "application/x-floor-six-skill";

/** The tools that can be handed out, and the way to one more pair of hands. */
export function DevShed({ skills, onOpen }: { skills: Skill[]; onOpen: (skill: Skill) => void }) {
  const { book, crew: { crew, change }, words: { crew: say } } = useDesk();
  if (!crew) return null;
  const coders = crew.mates.filter(({ role }) => role === "coder");
  const full = coders.length >= MOST_CODERS;
  return (
    <div className="dev-shed flex flex-none items-center gap-1 border-t border-[#8a5c38] bg-[#2a1b1e] px-1.5 py-1.5">
      <ul aria-label={say.shed} className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
        {skills.map((skill) => <li key={skill.id} className="flex-none"><button type="button" draggable onDragStart={(event) => { event.dataTransfer.setData(CARRIED, skill.id); event.dataTransfer.effectAllowed = "copy"; }} onClick={() => onOpen(skill)} title={`${skill.name}. ${say.drag}`} aria-label={skill.name} className="grid size-8 cursor-grab place-items-center bg-[#4a3336] hover:bg-[#75565a] active:cursor-grabbing pointer-coarse:size-10"><DevItem id={skill.id} size={24} /></button></li>)}
        <li className="flex-none"><button type="button" onClick={() => onOpen({ id: freeId(crew.skills.map(({ id }) => id), "skill"), name: say.start, about: "", text: "", from: "own" })} title={say.newSkill} aria-label={say.newSkill} className="grid size-8 place-items-center border border-dashed border-[#8a5c38] text-[#e3c26a] hover:bg-[#4a3336] pointer-coarse:size-10"><Plus size={15} /></button></li>
      </ul>
      <button type="button" disabled={full} onClick={() => change((old) => hire(old, NEW_NAMES, coders.at(-1)!.model, book?.agents.map(({ id }) => id) ?? []))} title={full ? say.full : say.hireWhat} className="key h-8 flex-none px-2.5"><UserPlus size={14} aria-hidden />{say.hire}</button>
    </div>
  );
}
