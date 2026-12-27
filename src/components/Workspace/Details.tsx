import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { lesson } from "@/content/lesson";
import { workspace } from "@/content/workspace";
import type { Director, View } from "@/team/director";
import type { Role } from "@/team/staff";
import { Bill, Session, Total } from "../Bill";
import { Flow } from "../Flow";
import { Board } from "./Board";
import { Log } from "./Log";
import { Papers } from "./Papers";
import { Talk } from "./Talk";

export type Tab = "chat" | "files" | "map" | "board" | "log" | "cost";

/** Everything else, once you ask for it: each with a plain name and one line on what is in it. */
export function Details({ director, view, spin, tab, onTab, picked, onPick, followed, onWatch }: { director: Director; view: View; spin: string; tab: Tab; onTab: (tab: Tab) => void; picked: string | null; onPick: (id: string | null) => void; followed: Role | null; onWatch: (id: Role | null) => void }) {
  const { ui, lang } = view.look;
  const { plan } = view;
  const words = workspace(view.look);
  const items: [Tab, string, ReactNode][] = [
    ["chat", words.chat, words.chatWhy], ["files", words.files, words.filesWhy], ["map", words.map, words.mapWhy],
    ["board", words.board, words.boardWhy], ["log", words.log, words.logWhy], ["cost", words.cost, <>{words.costWhy} <Total view={view} /></>],
  ];
  const needsPlan = !plan && (tab === "files" || tab === "map" || tab === "board");
  return (
    <section id="papers" aria-label={words.views} className="flex h-[36rem] min-h-0 w-full min-w-0 scroll-mt-20 flex-col lg:h-full">
      <div role="group" aria-label={words.views} className="grid shrink-0 grid-cols-2 gap-1 bg-[var(--wall)] p-1 sm:grid-cols-3 lg:grid-cols-6">
        {items.map(([id, name, why]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => onTab(id)} className="min-h-11 min-w-0 bg-[var(--soft)] px-2 py-1 text-left leading-tight text-[var(--t0)] hover:bg-[var(--cool)] aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--soft)]">
            <b className="block font-semibold">{name}</b><span className="block">{why}</span>
          </button>
        ))}
      </div>
      <div className="f6-term flex min-h-0 flex-1 flex-col">
        {needsPlan ? <p className="grid h-full place-items-center px-6 text-center"><span className="max-w-[44ch]">{ui.empty}<Session view={view} /></span></p>
          : tab === "chat" ? <Talk director={director} view={view} />
            : tab === "log" ? <Log director={director} view={view} followed={followed} onWatch={onWatch} />
              : tab === "cost" ? <Bill view={view} />
                : tab === "map" ? <Flow director={director} view={view} plan={plan!} picked={picked} onPick={onPick} />
                  : tab === "board" ? <Board director={director} view={view} plan={plan!} spin={spin} />
                    : <Papers director={director} view={view} plan={plan!} />}
      </div>
      {view.phase === "done" && !view.live ? (
        <button type="button" onClick={() => director.setHired("review", view.away.includes("review"))} className="flex min-h-11 shrink-0 items-center justify-center gap-2 bg-[var(--soft)] px-3 font-semibold text-[var(--t0)] hover:bg-[var(--cool)]"><RotateCcw aria-hidden size={18} />{view.away.includes("review") ? lesson(lang).again : lesson(lang).bold}</button>
      ) : null}
    </section>
  );
}
