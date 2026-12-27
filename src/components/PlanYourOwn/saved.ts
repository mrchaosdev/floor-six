import { KINDS, OWN_LIMIT, TYPES, type OwnPlan } from "@/team/own";

const SAVED = "floor-six:plan";
/** Your own plans that made room for one from a link, newest last. */
const ASIDE = "floor-six:plans-aside";

function check(plan: OwnPlan | null): OwnPlan | null {
  if (!plan || typeof plan.ask !== "string" || !Array.isArray(plan.parts) || !plan.parts.length || plan.parts.length > OWN_LIMIT) return null;
  const ids: string[] = [];
  for (const part of plan.parts) {
    if (![part.id, part.title, part.goal].every((value) => typeof value === "string") || !KINDS.includes(part.kind) || !TYPES.includes(part.type) || !Array.isArray(part.needs) || !part.needs.every((id) => ids.includes(id))) return null;
    ids.push(part.id);
  }
  return plan;
}
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window */ } };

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
const putNamed = (list: NamedPlan[]) => { write(NAMED, list); return list; };
/** The same name again takes the place of the old one. */
export const keepPlan = (name: string, plan: OwnPlan) => putNamed([{ name, plan }, ...namedPlans().filter((one) => one.name !== name)].slice(0, PLAN_LIMIT));
export const dropPlan = (name: string) => putNamed(namedPlans().filter((one) => one.name !== name));

const aside = () => { const list = read(ASIDE); return Array.isArray(list) ? (list as OwnPlan[]) : []; };
export const hasAside = () => aside().length > 0;
/** Puts a plan from a link in the builder. Yours is kept. */
export function swapIn(plan: OwnPlan) {
  const mine = saved();
  const same = (other: OwnPlan) => JSON.stringify(other) === JSON.stringify(mine);
  if (mine && JSON.stringify(mine) !== JSON.stringify(plan) && !aside().some(same)) write(ASIDE, [...aside(), mine].slice(-5));
  save(plan);
}
/** Takes your newest one back. */
export function swapBack(): OwnPlan | null {
  const list = aside();
  const mine = list.pop() ?? null;
  write(ASIDE, list);
  try { return check(mine); } catch { return null; }
}
