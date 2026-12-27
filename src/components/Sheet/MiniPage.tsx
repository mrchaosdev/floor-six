import { useState } from "react";
import { langOf } from "@/content/words";
import { inkOn, isColor, money, type Draft } from "@/team/outputs";
import { words, items } from "./read";
import { Text } from "./Text";
import { Title } from "./Title";

/** A page you can really use: pick things, see the total, press the button. */
export function MiniPage({ page }: { page: Draft }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);
  const goods = items<{ name?: string; price?: number }>(page.items);
  const total = goods.reduce((sum, item, i) => sum + (picked[i] ?? 0) * (Number(item.price) || 0), 0);
  const vi = langOf(`${words(page.title)} ${words(page.intro)}`) === "vi";
  const some = Object.values(picked).some(Boolean);
  const color = isColor(page.color) ? page.color : "#3f4fb8";
  const add = (i: number, by: number) => { setDone(false); setPicked({ ...picked, [i]: Math.max(0, (picked[i] ?? 0) + by) }); };
  return (
    <>
      <Title><Text at={["title"]}>{words(page.title)}</Text></Title>
      <p className="mt-1.5"><Text at={["intro"]}>{words(page.intro)}</Text></p>
      <ul className="mt-2.5">
        {goods.map((item, i) => (
          <li key={i} className="flex items-center gap-2 border-t border-[#26283a]/25 py-1.5">
            <span className="mr-auto min-w-0"><Text at={["items", i, "name"]}>{words(item.name)}</Text>{item.price ? <span className="block text-[.9em] text-[#4c4f66]">{money(Number(item.price), vi)}</span> : null}</span>
            {picked[i] ? <><button type="button" aria-label={vi ? `Bớt một ${item.name}` : `One ${item.name} less`} onClick={() => add(i, -1)} className="grid size-11 shrink-0 place-items-center border-2 border-[#26283a] leading-none font-semibold hover:bg-[#26283a] hover:text-white">-</button><span className="w-4 text-center tabular-nums">{picked[i]}</span></> : null}
            <button type="button" aria-label={vi ? `Thêm một ${item.name ?? ""}` : `Add one ${item.name ?? ""}`} onClick={() => add(i, 1)} className="grid size-11 shrink-0 place-items-center border-2 border-[#26283a] leading-none font-semibold hover:bg-[#26283a] hover:text-white">+</button>
          </li>
        ))}
      </ul>
      {words(page.button) ? <button type="button" disabled={!some} onClick={() => setDone(true)} className="mt-2 w-full px-3 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60" style={{ background: color, color: inkOn(color) }}>{words(page.button)}{total ? `, ${money(total, vi)}` : ""}</button> : null}
      <p role="status" className="mt-1.5 min-h-[1.4em] text-[.95em]">{done ? vi ? "Chạy được rồi. Chưa có gì được gửi đi thật đâu." : "It works. Nothing was really sent." : ""}</p>
    </>
  );
}
