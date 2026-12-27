import { useState } from "react";
import { inkOn, isColor, type Draft } from "@/team/outputs";
import { words, items } from "./read";
import { Title } from "./Title";

/** A page you can really use: pick things, see the total, press the button. */
export function MiniPage({ page }: { page: Draft }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);
  const goods = items<{ name?: string; price?: number }>(page.items);
  const total = goods.reduce((sum, item, i) => sum + (picked[i] ?? 0) * (Number(item.price) || 0), 0);
  const some = Object.values(picked).some(Boolean);
  const color = isColor(page.color) ? page.color : "#3f4fb8";
  const add = (i: number, by: number) => { setDone(false); setPicked({ ...picked, [i]: Math.max(0, (picked[i] ?? 0) + by) }); };
  return (
    <>
      <Title>{words(page.title)}</Title>
      <p className="mt-1.5">{words(page.intro)}</p>
      <ul className="mt-2.5">
        {goods.map((item, i) => (
          <li key={i} className="flex items-center gap-2 border-t border-[#26283a]/25 py-1.5">
            <span className="mr-auto min-w-0">{item.name}{item.price ? <span className="block text-[.9em] text-[#4c4f66]">${item.price}</span> : null}</span>
            {picked[i] ? <><button type="button" aria-label={`One ${item.name} less`} onClick={() => add(i, -1)} className="grid size-8 place-items-center border-2 border-[#26283a] leading-none font-semibold hover:bg-[#26283a] hover:text-white">-</button><span className="w-4 text-center tabular-nums">{picked[i]}</span></> : null}
            <button type="button" aria-label={`Add one ${item.name ?? ""}`} onClick={() => add(i, 1)} className="grid size-8 place-items-center border-2 border-[#26283a] leading-none font-semibold hover:bg-[#26283a] hover:text-white">+</button>
          </li>
        ))}
      </ul>
      {words(page.button) ? <button type="button" disabled={!some} onClick={() => setDone(true)} className="mt-2 w-full px-3 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60" style={{ background: color, color: inkOn(color) }}>{words(page.button)}{total ? `, $${total}` : ""}</button> : null}
      <p role="status" className="mt-1.5 min-h-[1.4em] text-[.95em]">{done ? "It works. Nothing was really sent." : ""}</p>
    </>
  );
}
