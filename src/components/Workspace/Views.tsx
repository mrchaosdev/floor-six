import type { ReactNode } from "react";
import type { Director, View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { workspace } from "@/content/workspace";
import type { Role } from "@/team/staff";
import { Bill, Session, Total } from "../Bill";
import { Flow } from "../Flow";
import { Board } from "./Board";
import { Log } from "./Log";
import { Papers } from "./Papers";

export type Tab = "office" | "papers" | "flow" | "board" | "log" | "cost";

/** The room first. Everything else waits behind a tab, and takes the room’s place while you look at it. */
export function Views({ director, view, spin, tab, onTab, picked, onPick, followed, onWatch }: { director: Director; view: View; spin: string; tab: Tab; onTab: (tab: Tab) => void; picked: string | null; onPick: (id: string | null) => void; followed: Role | null; onWatch: (id: Role | null) => void }) {
  const { ui } = view.look;
  const { plan } = view;
  const words = workspace(view.look);
  const label: Record<Tab, ReactNode> = {
    office: words.office, papers: view.phase === "done" ? <span className="inline-block first-letter:uppercase">{ui.result}</span> : ui.papers,
    flow: lesson(view.look.lang).flow, board: ui.board, log: words.log, cost: <>{lesson(view.look.lang).cost.tab} <Total view={view} /></>,
  };
  return (
    <>
      <div role="group" aria-label={words.views} className="grid min-w-0 grid-cols-3 border-t-[3px] border-[var(--ink)] bg-[var(--wall)] [grid-area:tabs] lg:flex lg:overflow-x-auto lg:border-t-0 lg:[scrollbar-width:thin]">
        {(Object.keys(label) as Tab[]).map((id) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => onTab(id)} className="min-h-11 min-w-0 shrink-0 border-r-2 border-b-2 border-[var(--ink)] px-2 font-semibold leading-tight hover:bg-white lg:whitespace-nowrap focus-visible:!-outline-offset-4 aria-pressed:bg-[var(--ink)] aria-pressed:text-white aria-pressed:focus-visible:!outline-[#ffdc5e] lg:min-h-10 lg:border-b-0 lg:px-4">{label[id]}</button>)}
      </div>
      {tab === "office" ? null : (
        <section id="papers" aria-label={words.views} className="f6-term z-10 flex h-[32rem] min-h-0 min-w-0 scroll-mt-20 flex-col border-t-[3px] border-[var(--ink)] [grid-area:panel] lg:h-auto lg:[grid-area:stage]">
          <div className="min-h-0 flex-1">
            {tab === "log" ? <Log director={director} view={view} followed={followed} onWatch={onWatch} />
              : tab === "cost" ? <Bill view={view} />
                : !plan ? <p className="grid h-full place-items-center px-6 text-center"><span className="max-w-[44ch]">{ui.empty}<Session view={view} /></span></p>
                  : tab === "flow" ? <Flow director={director} view={view} plan={plan} picked={picked} onPick={onPick} />
                    : tab === "board" ? <Board director={director} view={view} plan={plan} spin={spin} />
                      : <Papers director={director} view={view} plan={plan} />}
          </div>
        </section>
      )}
    </>
  );
}
