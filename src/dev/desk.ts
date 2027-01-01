import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { DevWords } from "@/content/dev";
import type { Lang } from "@/team/jobs";
import { bare } from "./fix";
import type { ErrorCode, NewNote, Plan, Project } from "./wire";
import type { Link } from "./client";
import type { Book, DevStore } from "./store";
import type { Doc, Docs } from "./docs";
import type { TabId } from "./tabs";
import type { TreeModel } from "./tree";
import type { Problem } from "./problems";
import type { Tested } from "./tests";
import type { CrewDesk } from "./crew";
import type { FixId } from "./fix";
import type { MakersDesk } from "./makers";
import type { CodeDesk } from "./code";
import type { CodeWish } from "./wire";

export type Question = { title: string; text: string; /** Shown whole, in the font of code. */ code?: string; answers: { id: string; label: string; look?: "main" | "danger" }[] };
export type Place = { line: number; column?: number };
/** Where a button may take you. Each of them is on the screen already, except on a phone. */
export type Part = "team" | "files" | "code" | "you" | "git" | "terminal" | "runs" | "problems" | "log";

/** What every part of the desk needs. */
export type Desk = {
  /** There is no server: what is shown was recorded. */
  demo: boolean;
  lang: Lang;
  speakIn(lang: Lang): void;
  words: DevWords;
  link: Link;
  store: DevStore;
  project: Project;
  docs: Docs;
  tree: TreeModel;
  /** The job that is shown. */
  book: Book | null;
  open(tab: TabId, options?: { quiet?: boolean; /** In the other half of the screen. */ beside?: boolean }): void;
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
  /** Does what the button under a problem says. */
  fix(id: FixId): void;
  /** The plan as it is being changed, before it is approved. */
  draft: Plan | null;
  setDraft(plan: Plan | null): void;
  /** The changes that are shown: of one agent, or of everybody. */
  whose: string | null;
  showDiff(agent: string | null, at?: { path: string; line?: number | null }): void;
  /** The file and the line the changes have to go to next. */
  diffAt: { path: string; line: number | null; turn: number } | null;
  /** Brings a part of the desk into view and puts the keyboard there. */
  goTo(part: Part): void;
  /** Files of a finished job that the person does not want. Both buttons that take the result leave them out. */
  left: Set<string>;
  setLeft(change: (old: Set<string>) => Set<string>): void;
  /** What stands in the box for the next commit. */
  message: string;
  setMessage(text: string): void;
  /** The person committed something since the job that is shown came into the project. */
  committed: boolean;
  onCommit(): void;
  books: Book[];
  /** Who is in the team, with their models and skills. */
  crew: CrewDesk;
  /** Which AI is connected. */
  makers: MakersDesk;
  /** Opens a new copy of the sample project, where agents may work. */
  practise(): void;
  chooseJob(id: string): void;
  /** Notes that were written and not sent yet, for the job that is shown. */
  pinned: NewNote[];
  setPinned(change: (old: NewNote[]) => NewNote[]): void;
  /** What stands in the box for the next job. */
  wish: { text: string; files: string[] };
  setWish(wish: { text: string; files: string[] }): void;
  problems: Problem[];
  /** What the language servers know, when the person let them. */
  code: CodeDesk;
  /** Goes to where the name at the cursor comes from, or shows everywhere it is used. */
  where(wish: CodeWish): void;
  /** Websites on this computer that some program said it is serving. */
  addresses: string[];
  /** What a terminal of the person printed since the last command. */
  heard(terminal: string, text: string | null): void;
  /** The tests of the project when the person last ran them. */
  tested: Tested | null;
  /** Types the test command of the project into a terminal of the person. */
  runTests(): void;
  /** A line that somebody pressed a button for, for the terminal to type. */
  typed: { text: string; turn: number } | null;
  moved(from: string, to: string): void;
  trashed(path: string): void;
};

export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => useContext(DeskContext)!;

export const useDoc = (docs: Docs, path: string): Doc | undefined => useSyncExternalStore(docs.subscribe, () => docs.get(path));

/** Whether something is on its way to the server, and a way to send that lets nothing else through until it is back. Two presses in a row come before the page is drawn again. */
export function useOnce() {
  const going = useRef(false);
  const [busy, setBusy] = useState(false);
  const once = async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    if (going.current) return undefined;
    going.current = true;
    setBusy(true);
    try { return await work(); } finally { going.current = false; setBusy(false); }
  };
  return [busy, once] as const;
}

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

/** A line of code. */
export const lineTall = () => (media("(pointer: coarse)") ? 30 : 20);

export const money = (usd: number | null, lang: Lang) => (usd === null ? "?" : `$${new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(usd)}`);
export const short = (tokens: number, lang: Lang) => new Intl.NumberFormat(lang, { notation: "compact", maximumFractionDigits: 1 }).format(tokens);
export const clock = (at: number) => new Date(at).toTimeString().slice(0, 8);
/** "5 minutes ago". */
export function ago(at: number, lang: Lang) {
  const seconds = Math.max(0, (Date.now() - at) / 1000);
  const [, unit] = ([[60, "second"], [3600, "minute"], [86_400, "hour"], [Infinity, "day"]] as const).find(([most]) => seconds < most)!;
  const each = { second: 1, minute: 60, hour: 3600, day: 86_400 }[unit];
  return new Intl.RelativeTimeFormat(lang, { numeric: "auto", style: "narrow" }).format(-Math.round(seconds / each), unit);
}

/** What stopped the work, and what to do about it. */
export const whyOf = (words: DevWords, { code, message }: { code: ErrorCode; message: string }) => words.ends[bare(message)] ?? words.errors[code];
