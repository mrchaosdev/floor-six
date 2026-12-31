import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Bot, CircleArrowUp, CircleX, GitBranch, Hand, LayoutDashboard, PanelBottom, PanelLeft, PanelRight, RotateCcw, Settings, TriangleAlert, Wallet } from "lucide-react";
import { cn } from "@/lib/cn";
import { money, useDesk } from "@/dev/desk";
import { asideToday, hearAside } from "@/dev/inline";
import { hideSide, usePanes, usualPanes } from "@/dev/panes";
import { useSettings } from "@/dev/settings";
import { spentOn, waitsFor } from "@/dev/store";
import type { Update } from "@/dev/wire";

const SIDES = [["left", PanelLeft], ["below", PanelBottom], ["right", PanelRight]] as const;

/** One thin line at the bottom. Every word on it is a way to the place it is about. */
export function DevStatus() {
  const { link, store, project, words, lang, book, problems, goTo, open } = useDesk();
  const { status: say } = words;
  const { data } = useSyncExternalStore(store.subscribe, store.get);
  const { hidden, sizes } = usePanes();
  const { updates } = useSettings();
  const [update, setUpdate] = useState<Update | null>(null);
  useEffect(() => {
    let here = true;
    // Without the network there is nothing to say: whoever asked for this did not ask right now.
    if (updates && !link.demo) link.call<Update>("GET", "/update").then((one) => { if (here) setUpdate(one); }, () => {});
    return () => { here = false; };
  }, [link, updates]);
  const errors = problems.filter(({ level }) => level === "error").length;
  const working = data.jobs.flatMap(({ agents }) => agents).filter(({ state }) => state === "working" || state === "thinking").length;
  const waiting = data.jobs.reduce((sum, one) => sum + waitsFor(one), 0);
  const start = new Date().setHours(0, 0, 0, 0);
  const aside = useSyncExternalStore(hearAside, asideToday);
  const spent = [link.demo ? 0 : aside, ...data.jobs.filter(({ job }) => job.created >= start).map((one) => spentOn(one).usd)];
  const today = spent.some((usd) => usd === null) ? null : spent.reduce<number>((sum, usd) => sum + usd!, 0);
  const item = (key: string, title: string, go: () => void, inside: ReactNode, look = "") => <button key={key} type="button" title={title} onClick={go} className={cn("flex h-full items-center gap-1.5 px-2 hover:bg-[var(--t5)] hover:text-white", look)}>{inside}</button>;
  return (
    <footer className="dev-status flex h-6 flex-none items-center border-t bg-[var(--t1)] px-1 text-[12px] whitespace-nowrap max-lg:hidden">
      {item("git", say.git, () => goTo("git"), <><GitBranch size={12} aria-hidden />{project.git ? project.git.branch ?? words.top.noBranch : words.top.noGit}{project.git?.dirty ? <span className="text-[var(--sun)]">±{project.git.dirty}</span> : null}</>)}
      {item("problems", say.problems, () => goTo("problems"), <><CircleX size={12} aria-hidden className={errors ? "text-[var(--red)]" : ""} />{errors}<TriangleAlert size={12} aria-hidden className="ml-1" />{problems.length - errors}</>)}
      {item("agents", say.agents, () => goTo("team"), <><Bot size={13} aria-hidden className={working ? "text-[var(--green)]" : ""} />{say.working(working)}</>)}
      {waiting ? item("you", say.you, () => (book && waitsFor(book) ? goTo("you") : open("board")), <><Hand size={12} aria-hidden />{say.waiting(waiting)}</>, "bg-[var(--sun)] font-semibold text-[#14182f] hover:bg-[#ffdc6b] hover:text-[#14182f]") : null}
      <span className="flex-1" />
      {updates && update?.newer ? <a href={update.page} target="_blank" rel="noreferrer" title={words.settings.about.getWhat} className="flex h-full items-center gap-1.5 px-2 text-[var(--sun)] hover:bg-[var(--t5)]"><CircleArrowUp size={12} aria-hidden />{words.settings.about.get(update.latest!)}</a> : null}
      {item("money", say.money, () => open("board"), <><Wallet size={12} aria-hidden />{say.today} {money(today, lang)}</>)}
      {item("board", say.board, () => open("board"), <><LayoutDashboard size={12} aria-hidden />{words.board.title}</>)}
      {SIDES.map(([id, Icon]) => <button key={id} type="button" aria-pressed={!hidden.includes(id)} title={say.side(words.panes.names[id], hidden.includes(id))} aria-label={say.side(words.panes.names[id], hidden.includes(id))} onClick={() => hideSide(id)} className={cn("icon h-full", !hidden.includes(id) && "text-[var(--t4)]")}><Icon size={13} /></button>)}
      {hidden.length || Object.keys(sizes).length ? <button type="button" onClick={usualPanes} title={words.panes.reset} aria-label={words.panes.reset} className="icon h-full"><RotateCcw size={12} /></button> : null}
      <button type="button" onClick={() => open("settings")} title={words.settings.title} aria-label={words.settings.title} className="icon h-full"><Settings size={13} /></button>
    </footer>
  );
}
