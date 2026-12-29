import { Plus, X } from "lucide-react";
import { RECIPES, type Recipe } from "@/content/dev-recipes";
import { useDesk } from "@/dev/desk";
import { MOST_RECIPES, setSettings, useSettings } from "@/dev/settings";

/** What a recipe of your own is called: how its first line begins. */
const nameFor = (text: string) => { const [line] = text.trim().split("\n"); return line.length > 28 ? `${line.slice(0, 27).trimEnd()}…` : line; };

/** Jobs that are written already. One press puts the words into the box, and what stands there can become one too. */
export function DevRecipes({ text, onPick }: { text: string; onPick: (text: string) => void }) {
  const { words: { brief: { recipes: say } }, lang, ask } = useDesk();
  const { recipes: own } = useSettings();
  const all = RECIPES[lang], written = text.trim();
  const pick = async (one: Recipe) => {
    // Your own words are not thrown away for a recipe, and one recipe may follow another.
    const yours = written && ![...all, ...own].some((other) => other.text.trim() === written);
    if (yours && await ask({ title: say.over, text: say.overWhat, answers: [{ id: "no", label: say.no }, { id: "yes", label: say.yes, look: "danger" }] }) !== "yes") return;
    onPick(one.text);
  };
  const isNew = written && own.length < MOST_RECIPES && ![...all, ...own].some((one) => one.text.trim() === written);
  const chip = "bg-[var(--t5)] px-2 py-0.5 text-[12px] hover:bg-[var(--t2)] hover:text-white pointer-coarse:min-h-11";
  return (
    <div role="group" aria-label={say.title} className="dev-recipes flex flex-wrap gap-1">
      {all.map((one) => <button key={one.name} type="button" title={one.text} onClick={() => void pick(one)} className={chip}>{one.name}</button>)}
      {own.map((one, n) => (
        <span key={`${n}${one.name}`} className="flex bg-[var(--t5)] text-[12px]">
          <button type="button" title={one.text} onClick={() => void pick(one)} className="max-w-44 truncate py-0.5 pl-2 text-[var(--sun)] hover:text-white pointer-coarse:min-h-11">{one.name}</button>
          <button type="button" onClick={() => setSettings({ recipes: own.filter((other) => other !== one) })} title={say.drop(one.name)} aria-label={say.drop(one.name)} className="icon size-5!"><X size={11} /></button>
        </span>
      ))}
      {isNew ? <button type="button" onClick={() => setSettings({ recipes: [...own, { name: nameFor(text), text: written }] })} title={say.keepWhat} className="flex items-center gap-1 px-1 text-[12px] text-[var(--dim)] hover:text-white pointer-coarse:min-h-11"><Plus size={12} aria-hidden />{say.keep}</button> : null}
    </div>
  );
}
