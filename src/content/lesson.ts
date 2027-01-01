import type { Lang } from "../team/jobs";
import type { OwnPlan, OwnType } from "../team/own";
import type { Step } from "../team/cost";
import { named, type Kind } from "../team/staff";

/** Everything the page says to explain how a team of agents works. */
export type Lesson = {
  guide: string; idle: string; pause: string; go: string;
  flow: string; splits: string; checks: string; nobody: string; result: string; gets: string; blind: string; gives: string; why: string;
  request: string; slip: string; goal: string; yourChat: string; others: string; copy: string; copied: string; copyFailed: string; follow: string; tap: string;
  lead: { gets: string[]; blind: string[]; gives: string[]; why: string };
  review: { gets: string[]; blind: string[]; gives: string[]; why: string };
  final: { gets: string[]; blind: string[]; gives: string[]; why: string };
  side: string; waits: (files: string) => string;
  /** After a run: what happens without the checker? */
  bold: string; unchecked: string; again: string;
  own: {
    title: string; intro: string; ask: string; name: string; goal: string; goalHint: string; who: string; type: string; waits: string; add: string; full: string; remove: string; open: string; coach: string; fine: string; one: string; team: string; steps: (n: number) => string; run: string; copy: string; skill: string; skillWhy: string; skillSaved: (name: string) => string; reset: string; live: string; script: string;
    kinds: Record<Kind, string>; types: Record<OwnType, string>; sample: OwnPlan;
    share: { share: string; copied: string; paste: string; byHand: string; peek: string; peekTitle: string; title: string; broken: string; close: string; watch: string; edit: string; back: string; first: string; then: string; together: (n: number) => string; noGoal: string; finish: string; unchecked: string };
  };
  makers: { title: string; intro: string; all: (name: string) => string; mix: string; noKey: string; key: (name: string) => string; on: string; off: string; reads: string; server: string;
    pick: string; address: string; model: string; optionalKey: string; ollama: string; fillOllama: string; onlyLocal: string; installed: string; connectedHere: string; connectedOwn: string };
  stuck: { label: string; title: string; trying: string; next: (time: string) => string; yours: string; retry: string; stop: string; pick: string };
  cost: {
    byMaker: string; sizes: [string, string, string];
    tab: string; head: string[]; all: string; steps: Record<Step, string>; where: string; what: string; whatNote: string;
    empty: string; real: string; demo: string; more: string; noPrice: string; session: string;
  };
  enough: {
    title: string; intro: string; /** What to try, so both ends are seen. */ find: string; jobs: [string, boolean[]][]; try: string; parts: string; workers: string; fewer: string; more: string; part: string; needs: (n: number) => string; free: string;
    lanes: [string, string, string]; one: string; team: string; steps: (n: number) => string; asks: (n: number) => string; single: string; chain: string; faster: (saved: number) => string; slower: string; idle: (n: number) => string; note: string;
  };
};

const HERE: Partial<Record<Lang, Lesson>> = {};
const COMING: Partial<Record<Lang, Promise<Lesson>>> = {};
const FETCH: Record<Lang, () => Promise<{ lesson: Lesson }>> = { en: () => import("./en/lesson"), vi: () => import("./vi/lesson") };

/** The first page can do without the lessons, so they come right after it. */
export const loadLesson = (lang: Lang): Promise<Lesson> => (COMING[lang] ??= FETCH[lang]().then((it) => (HERE[lang] = it.lesson), (error) => { delete COMING[lang]; throw error; }));
/** On the pages that explain. Opened before the lessons are there, such a page waits for them: React takes a promise that is thrown for that. */
export function lesson(lang: Lang): Lesson {
  const it = HERE[lang];
  if (!it) throw loadLesson(lang);
  return named(it);
}
