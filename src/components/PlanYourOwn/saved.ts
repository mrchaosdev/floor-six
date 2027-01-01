import { isOwn } from "@/team/staff";
import { KINDS, OWN_LIMIT, TYPES, type OwnPlan } from "@/team/own";

const SAVED = "floor-six:plan";
/** Your own plans that made room for one from a link, newest last. */
const ASIDE = "floor-six:plans-aside";

function check(plan: OwnPlan | null): OwnPlan | null {
  if (!plan || typeof plan.ask !== "string" || !Array.isArray(plan.parts) || !plan.parts.length || plan.parts.length > OWN_LIMIT) return null;
  const ids: string[] = [];
  for (const part of plan.parts) {
    if (![part.id, part.title, part.goal].every((value) => typeof value === "string") || !KINDS.includes(part.kind) || !TYPES.includes(part.type) || !Array.isArray(part.needs) || !part.needs.every((id) => ids.includes(id)) || (part.who !== undefined && !isOwn(part.who))) return null;
    ids.push(part.id);
  }
  return plan;
}
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full, or a private window */ } };

/** A plan from outside, or nothing when it is none. */
export const readPlan = (value: unknown): OwnPlan | null => { try { return check(value as OwnPlan | null); } catch { return null; } };

export function saved(): OwnPlan | null {
  try { return check(read(SAVED) as OwnPlan | null); } catch { return null; }
}
export const save = (plan: OwnPlan) => write(SAVED, plan);

/** Plans you gave a name, newest first. */
export type NamedPlan = { name: string; plan: OwnPlan };
const NAMED = "floor-six:plans";
export const PLAN_LIMIT = 20;
export const PLAN_NAME = 60;
export function namedPlans(): NamedPlan[] {
  const list = read(NAMED);
  if (!Array.isArray(list)) return [];
  return list.flatMap((one: NamedPlan | null) => { try { const plan = one && typeof one.name === "string" && one.name ? check(one.plan) : null; return plan ? [{ name: one!.name, plan }] : []; } catch { return []; } }).slice(0, PLAN_LIMIT);
}
/** What is kept afterwards: the same as before when the browser refuses. */
const putNamed = (list: NamedPlan[]) => { write(NAMED, list); return namedPlans(); };
/** The same name again takes the place of the old one. With a full shelf nothing is pushed off it. */
export function keepPlan(name: string, plan: OwnPlan): NamedPlan[] {
  const others = namedPlans().filter((one) => one.name !== name);
  return others.length < PLAN_LIMIT ? putNamed([{ name, plan }, ...others]) : namedPlans();
}
export const dropPlan = (name: string) => putNamed(namedPlans().filter((one) => one.name !== name));

/** For a browser that saves nothing: until the page closes they are still here. */
let unsaved: OwnPlan[] | null = null;
const aside = () => { if (unsaved) return [...unsaved]; const list = read(ASIDE); return Array.isArray(list) ? (list as OwnPlan[]) : []; };
function putAside(list: OwnPlan[]) {
  try { localStorage.setItem(ASIDE, JSON.stringify(list)); unsaved = null; } catch { unsaved = list; }
}
export const hasAside = () => aside().length > 0;
/** Puts another plan in the builder. Yours is kept. */
export function swapIn(plan: OwnPlan, mine = saved()) {
  const same = (other: OwnPlan) => JSON.stringify(other) === JSON.stringify(mine);
  if (mine && JSON.stringify(mine) !== JSON.stringify(plan) && !aside().some(same)) putAside([...aside(), mine].slice(-5));
  save(plan);
}
/** Takes your newest one back. What you wrote meanwhile goes to the end of the row, so nothing is lost. */
export function swapBack(now?: OwnPlan): OwnPlan | null {
  const list = aside();
  const mine = list.pop() ?? null;
  putAside(now ? [now, ...list] : list);
  try { return check(mine); } catch { return null; }
}
