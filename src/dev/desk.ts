import { createContext, useContext, useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import type { DevWords } from "@/content/dev";
import type { Lang } from "@/team/jobs";
import type { Plan, Project } from "./wire";
import type { Link } from "./client";
import type { Book, DevStore } from "./store";
import type { Doc, Docs } from "./docs";
import type { TabId } from "./tabs";
import type { TreeModel } from "./tree";

export type Question = { title: string; text: string; /** Shown whole, in the font of code. */ code?: string; answers: { id: string; label: string; look?: "main" | "danger" }[] };
export type Place = { line: number; column?: number };

/** What every part of the desk needs. */
export type Desk = {
  lang: Lang;
  words: DevWords;
  link: Link;
  store: DevStore;
  project: Project;
  docs: Docs;
  tree: TreeModel;
  /** The job that is shown. */
  book: Book | null;
  open(tab: TabId, options?: { quiet?: boolean }): void;
  openFile(path: string, place?: Place): void;
  /** Where the editor has to go next. */
  target: { path: string; place: Place; turn: number } | null;
  /** A file that is called `name` somewhere in the project, for names that programs print. */
  openNamed(name: string, place?: Place): void;
  /** Gives back the id of the answer, or null when the person walked away from it. */
  ask(question: Question): Promise<string | null>;
  /** Says what went wrong and what can be done about it. */
  tell(error: unknown): void;
  say(text: string): void;
  /** The plan as it is being changed, before it is approved. */
  draft: Plan | null;
  setDraft(plan: Plan | null): void;
  /** The changes that are shown: of one agent, or of everybody. */
  whose: string | null;
  showDiff(agent: string | null): void;
  moved(from: string, to: string): void;
  trashed(path: string): void;
};

export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => useContext(DeskContext)!;

export const useDoc = (docs: Docs, path: string): Doc | undefined => useSyncExternalStore(docs.subscribe, () => docs.get(path));

/** Only the rows that can be seen, for lists that are too long to draw. Every row is as tall as the next. */
export function useRows(box: RefObject<HTMLElement | null>, count: number, tall: number) {
  const [view, setView] = useState({ top: 0, height: 700 });
  // The box may come later than the list, or be another one the next time.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { if (box.current !== host) setHost(box.current); });
  useEffect(() => {
    if (!host) return;
    const look = () => setView((old) => { const top = Math.floor(host.scrollTop / tall) * tall; return old.top === top && old.height === host.clientHeight ? old : { top, height: host.clientHeight }; });
    look();
    const size = new ResizeObserver(look);
    size.observe(host);
    host.addEventListener("scroll", look, { passive: true });
    return () => { size.disconnect(); host.removeEventListener("scroll", look); };
  }, [host, tall]);
  const from = Math.max(0, Math.min(Math.floor(view.top / tall) - 10, count));
  return { from, to: Math.min(count, Math.ceil((view.top + view.height) / tall) + 10) };
}

const media = (query: string) => typeof matchMedia === "function" && matchMedia(query).matches;
/** A finger needs more room than a mouse. */
export const rowTall = () => (media("(pointer: coarse)") ? 40 : 24);

export const money = (usd: number | null, lang: Lang) => (usd === null ? "?" : `$${new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(usd)}`);
export const short = (tokens: number, lang: Lang) => new Intl.NumberFormat(lang, { notation: "compact", maximumFractionDigits: 1 }).format(tokens);
export const clock = (at: number) => new Date(at).toTimeString().slice(0, 8);
