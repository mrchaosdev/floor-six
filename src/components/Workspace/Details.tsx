import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { lesson } from "@/content/lesson";
import { workspace } from "@/content/workspace";
import type { Director, View } from "@/team/director";
import type { Role } from "@/team/staff";
import { Bill, Session, Total } from "../Bill";
import { Flow } from "../Flow";
import { cn } from "@/lib/cn";
import type { Finished } from "@/team/past";
import { Board } from "./Board";
import { Log } from "./Log";
import { Papers } from "./Papers";
import { Replay } from "../Replay";
import { replayWords } from "@/content/replay";
import { Talk } from "./Talk";

export type Tab = "chat" | "files" | "map" | "board" | "log" | "cost" | "replay";

/** Everything else, once you ask for it: each with a plain name and one line on what is in it. */
export function Details({ director, view, spin, tab: open, onTab, picked, onPick, followed, onWatch, slim = false, job = null, onAnother, onTake }: { director: Director; view: View; spin: string; tab: Tab; onTab: (tab: Tab) => void; picked: string | null; onPick: (id: string | null) => void; followed: Role | null; onWatch: (id: Role | null) => void;
  /** Under the room, where the talk has a place of its own. */
  slim?: boolean; job?: Finished | null; onAnother?: () => void; onTake?: (how: "take" | "fill") => void }) {
  const { ui, lang } = view.look;
  const { plan } = view;
  const words = workspace(view.look);
  const items: [Tab, string, ReactNode][] = [
    ["chat", words.chat, words.chatWhy], ["files", words.files, words.filesWhy], ["map", words.map, words.mapWhy],
    ["board", words.board, words.boardWhy], ["log", words.log, words.logWhy], ["cost", words.cost, <>{words.costWhy} <Total view={view} /></>],
    ...(view.phase === "done" && plan ? [["replay", replayWords(lang).tab, replayWords(lang).why] as [Tab, string, ReactNode]] : []),
  ];
  // There is nothing to see again before it is over.
  const tab = open === "replay" && !(view.phase === "done" && plan) ? "map" : open;
  const needsPlan = !plan && (tab === "files" || tab === "map" || tab === "board");
  const again = view.phase === "done" && !view.live ? (
    <button type="button" onClick={() => director.setHired("review", view.away.includes("review"))} className={cn("flex shrink-0 items-center justify-center gap-2 px-3 font-semibold", slim ? "ml-auto min-h-10 text-[var(--t4)] hover:text-white" : "min-h-11 bg-[var(--soft)] text-[var(--t0)] hover:bg-[var(--cool)]")}><RotateCcw aria-hidden size={18} />{view.away.includes("review") ? lesson(lang).again : lesson(lang).bold}</button>
  ) : null;
  return (
    <section id="papers" aria-label={words.views} className="details flex h-[36rem] min-h-0 w-full min-w-0 scroll-mt-20 flex-col lg:h-full">
      {slim ? (
        <div role="group" aria-label={words.views} className="details-tabs-slim f6-dark flex min-h-10 shrink-0 overflow-x-auto border-b-2 border-[var(--t2)] bg-[var(--t1)] font-['Bai_Jamjuree'] text-[16px] text-[var(--t4)] [scrollbar-width:none]">
          {items.filter(([id]) => id !== "chat").map(([id, name]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => onTab(id)} className="shrink-0 px-4 font-semibold whitespace-nowrap hover:text-white aria-pressed:bg-[var(--t5)] aria-pressed:text-white">{id === "files" && view.phase === "done" ? <span className="inline-block first-letter:uppercase">{ui.result}</span> : name}{id === "cost" ? <> <Total view={view} /></> : null}</button>
          ))}
          {again}
        </div>
      ) : <div role="group" aria-label={words.views} className="details-tabs grid shrink-0 grid-cols-3 gap-1 bg-[var(--wall)] p-1 text-[var(--t0)]">
        {items.map(([id, name, why]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => onTab(id)} className="min-h-11 min-w-0 bg-[var(--soft)] px-2 py-1 text-left leading-tight text-[var(--t0)] hover:bg-[var(--cool)] aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--soft)]">
            <b className="block font-semibold">{name}</b><span className="block max-sm:sr-only">{why}</span>
          </button>
        ))}
        <p aria-hidden className="col-span-3 px-2 py-0.5 first-letter:uppercase sm:hidden">{items.find(([id]) => id === tab)?.[2]}</p>
      </div>}
      <div className="details-panel f6-term flex min-h-0 flex-1 flex-col">
        {needsPlan ? <p className="grid h-full place-items-center px-6 text-center"><span className="max-w-[44ch]">{ui.empty}<Session view={view} /></span></p>
          : tab === "chat" ? <Talk director={director} view={view} />
            : tab === "log" ? <Log director={director} view={view} followed={followed} onWatch={onWatch} />
              : tab === "cost" ? <Bill view={view} />
                : tab === "replay" ? <Replay key={view.job} director={director} view={view} plan={plan!} /> : tab === "map" ? <Flow director={director} view={view} plan={plan!} picked={picked} onPick={onPick} />
                  : tab === "board" ? <Board director={director} view={view} plan={plan!} spin={spin} />
                    : <Papers director={director} view={view} plan={plan!} job={job} onAnother={onAnother} onTake={onTake} />}
      </div>
      {slim ? null : again}
    </section>
  );
}
