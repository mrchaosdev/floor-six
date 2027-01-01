import { MODELS, priceOf, type Spend, type Use } from "./cost";
import type { Plan } from "./director";
import type { Lang } from "./jobs";
import type { Maker, Role, Tier } from "./staff";

const KEY = "floor-six:cap";
/** In dollars for one job. Enough for a few jobs with large models, and small enough to notice a runaway. */
export const USUAL_CAP = 1;
export const MOST_CAP = 1000;
/** Zero in the store means that somebody took the limit away. */
export function readCap(text: string | null): number | null {
  const value = text === null ? USUAL_CAP : Number(text);
  if (!Number.isFinite(value) || value < 0 || value > MOST_CAP || text?.trim() === "") return USUAL_CAP;
  return value || null;
}
export const keptCap = () => { try { return readCap(localStorage.getItem(KEY)); } catch { return USUAL_CAP; } };
export function keepCap(cap: number | null) { try { localStorage.setItem(KEY, String(cap ?? 0)); } catch { /* private window */ } }
/** What somebody typed, with a comma or a point. Null when it is no amount. */
export function amountOf(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(value) && value > 0 && value <= MOST_CAP ? value : null;
}

const local = (lang: Lang) => (lang === "vi" ? "vi-VN" : "en-US");
/** A limit: $1, $0.50. */
export const limitText = (n: number, lang: Lang) => `$${n.toLocaleString(local(lang), { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 4 })}`;
/** A guess gets two digits that mean something, no more. */
export const roughly = (n: number, lang: Lang) => `$${n.toLocaleString(local(lang), { maximumSignificantDigits: 2 })}`;

/** Real money of one job. Calls that are still running count with what is known of them. */
export const spentOn = (spends: Spend[], job: number) => spends.reduce((sum, spend) => sum + (spend.real && spend.job === job ? spend.uses.reduce((all, use) => all + (priceOf(use) ?? 0), 0) : 0), 0);

/** Tokens of one call, rather few and rather many. Guesses from the length of our instructions and of the prepared answers, with room for thinking. No real bill has been held against them yet. */
const SIZES = {
  make: { read: [1200, 3000], write: [400, 4000] }, check: { read: [1200, 3500], write: [80, 1500] },
  merge: { read: [1000, 3000], write: [400, 3500] }, paper: [250, 1200],
} as const;
export type Forecast = { low: number; high: number; /** Calls to a model. */ calls: [low: number, high: number]; /** Nobody knows the price of one of the models. */ unknown: boolean };

/** What a job may cost from here on, before anybody starts: once without a mistake, and once with every part sent back one time. The split is paid already. */
export function forecast(plan: Plan, { models, makers, away }: { models: Record<Role, Tier>; makers: Record<Role, Maker>; away: readonly Role[] }): Forecast {
  const { tasks, careful } = plan.job;
  const checked = !away.includes("review");
  const checker = MODELS[makers.review][careful ? models.lead : models.review], lead = MODELS[makers.lead][models.lead];
  const sum: [number, number] = [0, 0], calls: [number, number] = [0, 0];
  let unknown = false;
  const add = (end: 0 | 1, model: string, kind: "make" | "check" | "merge", papers: number, times = 1) => {
    const use: Use = { model, input: SIZES[kind].read[end] + papers * SIZES.paper[end], output: SIZES[kind].write[end], write: 0, writeLong: 0, read: 0 };
    const price = priceOf(use);
    if (price === null) unknown = true;
    sum[end] += (price ?? 0) * times;
    calls[end] += times;
  };
  // At worst everything can come back twice. Once is what a bad day looks like, and a wider range would say nothing.
  for (const end of [0, 1] as const) {
    const rounds = end && checked ? 2 : 1;
    for (const { id, needs } of tasks) {
      add(end, MODELS[plan.maker[id]][plan.tier[id]], "make", needs.length + (rounds > 1 ? 1 : 0), rounds);
      if (checked) add(end, checker, "check", needs.length + 1, rounds);
    }
    add(end, lead, "merge", tasks.length, rounds);
    if (checked) add(end, checker, "check", tasks.length + 1, rounds);
  }
  return { low: sum[0], high: sum[1], calls, unknown };
}
