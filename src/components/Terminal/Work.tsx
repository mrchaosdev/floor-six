import { useEffect, useState } from "react";
import type { Director, View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { Bill, Session, Total } from "../Bill";
import { Flow } from "../Flow";
import { Board } from "./Board";
import { Papers } from "./Papers";

/** The map while they work, then the files once there is something to read. */
export function Work({ director, view, spin, picked, onPick }: { director: Director; view: View; spin: string; picked: string | null; onPick: (id: string | null) => void }) {
  const { ui } = view.look;
  const { plan } = view;
  const words = lesson(view.look.lang);
  const [chosen, setChosen] = useState<"flow" | "board" | "papers" | "cost" | null>(null);
  const over = view.phase === "merging" || view.phase === "done";
  useEffect(() => setChosen(null), [over]);
  // Someone picked in the room wants to see the map.
  useEffect(() => { if (picked) setChosen("flow"); }, [picked]);
  const tab = chosen ?? (over ? "papers" : "flow");
  return (
    <section id="papers" aria-label={ui.papers} className="flex h-[29rem] min-w-0 flex-col border-t-2 border-[var(--t2)] xl:h-auto xl:min-h-0 xl:flex-1">
      {plan ? (
        <>
          <div role="group" aria-label={ui.papers} className="flex h-10 shrink-0 overflow-x-auto border-b-2 border-[var(--t2)] [scrollbar-width:none]">
            {(["flow", "board", "papers", "cost"] as const).map((id) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setChosen(id)} className="shrink-0 px-3 font-medium whitespace-nowrap hover:text-white aria-pressed:bg-[var(--t5)] aria-pressed:text-white sm:px-4">{id === "flow" ? words.flow : id === "cost" ? <>{words.cost.tab} <Total view={view} /></> : ui[id]}</button>)}
          </div>
          <div className="min-h-0 flex-1">{tab === "flow" ? <Flow director={director} view={view} plan={plan} picked={picked} onPick={onPick} /> : tab === "board" ? <Board director={director} view={view} plan={plan} spin={spin} /> : tab === "cost" ? <Bill view={view} /> : <Papers director={director} view={view} plan={plan} />}</div>
        </>
      ) : <p className="grid flex-1 place-items-center px-6 text-center"><span className="max-w-[44ch]">{ui.empty}<Session view={view} /></span></p>}
    </section>
  );
}
