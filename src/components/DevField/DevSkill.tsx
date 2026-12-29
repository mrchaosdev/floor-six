import { useEffect, useRef, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { dropSkill, freeId, tokensIn } from "@/dev/crew";
import { useDesk } from "@/dev/desk";
import type { Skill } from "@/dev/wire";
import { DevItem } from "./DevItem";

/** One skill to read and to change. One that is not kept yet comes into the shed when it is saved. */
export function DevSkill({ skill, onOpen, onClose }: { skill: Skill; onOpen: (skill: Skill) => void; onClose: () => void }) {
  const { crew: { crew, change }, words: { crew: say, middle }, ask } = useDesk();
  const box = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(skill.name);
  const [text, setText] = useState(skill.text);
  useEffect(() => { if (!box.current?.open) box.current?.showModal(); }, []);
  const own = skill.from === "own", kept = crew?.skills.some(({ id }) => id === skill.id) ?? false;
  const changed = name.trim() !== skill.name || text.trim() !== skill.text;
  const save = () => { const next = { ...skill, name: name.trim(), text: text.trim() }; change((old) => ({ ...old, skills: old.skills.some(({ id }) => id === skill.id) ? old.skills.map((one) => (one.id === skill.id ? next : one)) : [...old.skills, next] })); onClose(); };
  const leave = async () => { if (changed && own && await ask({ title: middle.closeAsk(name || skill.name), text: middle.closeText, answers: [{ id: "no", label: middle.cancel }, { id: "drop", label: middle.drop }] }) !== "drop") return; onClose(); };
  const remove = async () => { if (await ask({ title: say.removeAsk(skill.name), text: say.removeText, answers: [{ id: "no", label: middle.cancel }, { id: "yes", label: say.remove, look: "danger" }] }) === "yes") { change((old) => dropSkill(old, skill.id)); onClose(); } };
  return (
    <dialog ref={box} aria-label={skill.name} onCancel={(event) => { event.preventDefault(); void leave(); }} className="dev-skill m-auto w-[min(38rem,calc(100vw-2rem))] border border-[var(--t3)] bg-[var(--t0)] p-4 text-[var(--t4)] backdrop:bg-black/50">
      <div className="dev-skill-name flex items-center gap-3"><DevItem id={skill.id} size={32} />{own ? <input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} aria-label={say.name} className="field flex-1 text-[15px] font-semibold" /> : <h2 className="flex-1 text-[15px] font-semibold text-white">{skill.name}</h2>}</div>
      {skill.about ? <p className="mt-2 line-clamp-3">{skill.about}</p> : null}
      <textarea value={text} readOnly={!own} onChange={(event) => setText(event.target.value)} aria-label={say.text} spellCheck={false} rows={12} className="field mt-3 w-full resize-y leading-[1.6]" />
      <p className="mt-1 text-[12px] text-[var(--dim)]">{say.tokens(tokensIn(text))}. {own ? say.untried : say.home}</p>
      <div className="dev-skill-keys mt-4 flex flex-wrap gap-2">
        {own && kept ? <button type="button" onClick={() => void remove()} className="soft"><Trash2 size={13} aria-hidden />{say.remove}</button> : null}
        {own ? null : <button type="button" onClick={() => onOpen({ ...skill, id: freeId(crew?.skills.map(({ id }) => id) ?? [], "skill"), from: "own" })} className="soft"><Copy size={13} aria-hidden />{say.copy}</button>}
        <button type="button" onClick={() => void leave()} className="soft ml-auto">{say.close}</button>
        {own ? <button type="button" disabled={!name.trim() || !text.trim() || (kept && !changed)} onClick={save} className="key">{say.save}</button> : null}
      </div>
    </dialog>
  );
}
