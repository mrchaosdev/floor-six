import type { Job, Lang } from "./jobs";
import type { Spend } from "./cost";
import type { Look } from "../content/looks";
import { isOutput } from "./past";
import type { Output } from "./outputs";
import { MAKERS, OWN, TIERS, type Maker, type Tier } from "./staff";

/** A job that was not finished when the page closed. No keys and no chat. */
export type Kept = {
  version: 1; look: Look["id"]; lang: Lang; real: boolean;
  /** The split was still waiting for your yes. */
  asked: boolean;
  job: Job;
  /** The parts that are done. Whatever was halfway is made again. */
  done: Record<string, Output>;
  wishes: Record<string, string[]>; known: Record<string, string>;
  tier: Record<string, Tier>; maker: Record<string, Maker>;
  spends: Spend[];
};

const KEY = "floor-six:open";
const isText = (value: unknown): value is string => typeof value === "string";
const isMap = (value: unknown, fits: (item: unknown) => boolean) => Boolean(value) && typeof value === "object" && !Array.isArray(value) && Object.values(value as object).every(fits);
const isTexts = (value: unknown) => Array.isArray(value) && value.every(isText);
const WHO = ["gather", "analyse", "make1", "make2", ...OWN];

/** It may be from an older version, or changed by hand. */
export function isKept(value: unknown): value is Kept {
  const it = value as Kept | null;
  if (!it || typeof it !== "object" || it.version !== 1 || !["office", "farm", "night"].includes(it.look) || !["vi", "en"].includes(it.lang) || typeof it.real !== "boolean" || typeof it.asked !== "boolean") return false;
  const { job } = it;
  if (!job || !isText(job.ask) || !isText(job.plan) || !["vi", "en"].includes(job.lang) || !isTexts(job.assumed) || !Array.isArray(job.tasks) || !job.tasks.length) return false;
  const seen = new Set<string>();
  for (const task of job.tasks) {
    if (!task || ![task.id, task.title, task.goal, task.file, task.doing, task.type].every(isText) || !WHO.includes(task.who) || !isTexts(task.needs)) return false;
    seen.add(task.id);
  }
  if (seen.size !== job.tasks.length || job.tasks.some((task) => task.needs.some((id) => !seen.has(id) || id === task.id)) || !endsSomewhere(job)) return false;
  return isMap(it.done, isOutput) && isMap(it.wishes, isTexts) && isMap(it.known, isText) && isMap(it.tier, (tier) => TIERS.includes(tier as Tier)) && isMap(it.maker, (maker) => MAKERS.includes(maker as Maker)) && Array.isArray(it.spends);
}
/** Nobody waits for somebody who waits for them. */
function endsSomewhere({ tasks }: Job): boolean {
  const ready = new Set<string>();
  for (let more = true; more; ) {
    more = false;
    for (const { id, needs } of tasks) if (!ready.has(id) && needs.every((need) => ready.has(need))) { ready.add(id); more = true; }
  }
  return ready.size === tasks.length;
}

/** Kept by the tab, so two tabs with two jobs do not get in each other's way. */
export function keptJob(): Kept | null {
  try { const it: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null"); return isKept(it) ? it : null; } catch { return null; }
}
export function keepOpen(job: Kept | null) {
  try { if (job) sessionStorage.setItem(KEY, JSON.stringify(job)); else sessionStorage.removeItem(KEY); } catch { /* A full or closed store: the job goes on, it just cannot be picked up later. */ }
}
