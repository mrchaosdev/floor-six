import { BookOpen, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { tokensIn, toggle, withMate } from "@/dev/crew";
import { useDesk } from "@/dev/desk";
import type { Mate, Skill } from "@/dev/wire";
import { shortName } from "@/team/cost";
import { DevClothes } from "../DevClothes";
import { DevItem } from "./DevItem";

/** Which model thinks for somebody, and what they carry. */
export function DevGear({ mate, skills, onTold, onCheer }: { mate: Mate; /** Everything that can be carried. */ skills: Skill[]; onTold: () => void; onCheer?: (text: string) => void }) {
  const { lang, words, crew: { crew, change } } = useDesk();
  const { crew: say } = words;
  if (!crew) return null;
  const carried = mate.skills.flatMap((id) => skills.find((skill) => skill.id === id) ?? []), lost = mate.skills.filter((id) => !skills.some((skill) => skill.id === id));
  const price = crew.models.find(({ name }) => name === mate.model)?.price;
  const makers = [...new Set(crew.models.map(({ maker }) => maker))];
  const options = (maker: string) => crew.models.filter((one) => one.maker === maker).map(({ name }) => <option key={name} value={name}>{shortName(name)}</option>);
  return (
    <div className="dev-gear grid gap-3">
      <label className="grid gap-1"><span className="font-semibold text-white">{say.model}</span>
        <select value={mate.model} onChange={(event) => { const model = event.target.value; change((old) => withMate(old, mate.id, (one) => ({ ...one, model }))); const kind = Object.keys(say.models).find((one) => model.includes(one)); if (kind) onCheer?.(say.models[kind]); }} className="field">{makers.length > 1 ? makers.map((maker) => <optgroup key={maker} label={maker === "own" ? words.makers.own : "Claude"}>{options(maker)}</optgroup>) : makers.map(options)}</select>
        {price ? <span className="text-[12px] text-[var(--dim)]">{say.rate(price.input.toLocaleString(lang), price.output.toLocaleString(lang))}</span> : null}
      </label>
      <div className="dev-gear-skills">
        <p className="flex items-baseline justify-between gap-2"><b className="font-semibold text-white">{say.carries}</b><span className="text-[12px] text-[var(--dim)]">{carried.length ? say.tokens(carried.reduce((sum, skill) => sum + tokensIn(skill.text), 0)) : say.none}</span></p>
        <ul className="mt-1.5 grid grid-cols-2 gap-1">
          {skills.map((skill) => { const on = mate.skills.includes(skill.id); return <li key={skill.id} className="min-w-0"><button type="button" aria-pressed={on} title={skill.about} onClick={() => { change((old) => toggle(old, mate.id, skill)); onCheer?.(on ? (mate.skills.length > 1 ? say.got[1] : say.lost) : say.got[0]); }} className={cn("flex w-full items-center gap-2 border px-2 py-1 text-left", on ? "border-[var(--sun)] bg-[#4d3c14] text-white" : "border-[var(--t2)] hover:bg-[var(--t5)]")}><DevItem id={skill.id} /><span className="truncate">{skill.name}</span></button></li>; })}
          {lost.map((id) => <li key={id} className="col-span-2"><button type="button" onClick={() => change((old) => withMate(old, mate.id, (one) => ({ ...one, skills: one.skills.filter((other) => other !== id) })))} className="flex w-full items-center gap-2 border border-[var(--red)] px-2 py-1 text-left text-[var(--red)]"><X size={13} aria-hidden /><span className="truncate">{say.gone}: {id.replace("home/", "")}</span></button></li>)}
        </ul>
      </div>
      <DevClothes id={mate.id} />
      <button type="button" onClick={onTold} className="soft"><BookOpen size={13} aria-hidden />{say.told}</button>
    </div>
  );
}
