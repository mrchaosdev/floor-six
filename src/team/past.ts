import type { Lang } from "./jobs";
import type { Output } from "./outputs";

/** A prompt for one part of a job, to paste into a chat of its own. */
export type Step = { title: string; file: string; text: string };
/** What a job looked like before it was changed. */
export type Version = { ask: string; final: Output; parts: { file: string; output: Output }[] };
/** A finished job, with all it takes to show it again or do it elsewhere. No keys and no chat. */
export type Finished = { ask: string; lang: Lang; real: boolean; at: number; final: Output; parts: { file: string; output: Output }[]; prompt: string; steps: Step[];
  /** You wrote on it. */
  edited?: boolean;
  /** The version before the last change you asked for, or before you wrote on it. */
  before?: Version };
export const versionOf = ({ ask, final, parts }: Finished): Version => ({ ask, final, parts });

const KEY = "floor-six:done";
export const PAST_LIMIT = 50;
const TYPES: Output["type"][] = ["text", "table", "poster", "chart", "page", "floor", "final"];

const isText = (value: unknown): value is string => typeof value === "string";
export const isOutput = (value: unknown): value is Output => Boolean(value) && typeof value === "object" && TYPES.includes((value as Output).type);
const areParts = (parts: unknown) => Array.isArray(parts) && parts.every((part) => part && isText(part.file) && isOutput(part.output));
/** What is kept may be from an older version, or changed by hand. */
export function isFinished(value: unknown): value is Finished {
  const it = value as Finished | null;
  return Boolean(it) && typeof it === "object" && isText(it!.ask) && (it!.lang === "vi" || it!.lang === "en") && typeof it!.real === "boolean" && Number.isFinite(it!.at) && isOutput(it!.final) && isText(it!.prompt)
    && areParts(it!.parts) && (it!.before === undefined || (Boolean(it!.before) && isText(it!.before!.ask) && isOutput(it!.before!.final) && areParts(it!.before!.parts)))
    && Array.isArray(it!.steps) && it!.steps.every((step) => step && isText(step.title) && isText(step.file) && isText(step.text));
}

/** Newest first. The one with the same start is the same job, changed since. */
export const withJob = (list: Finished[], job: Finished) => [job, ...list.filter(({ at }) => at !== job.at)].slice(0, PAST_LIMIT);

export function pastJobs(): Finished[] {
  try { const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(list) ? list.filter(isFinished) : []; } catch { return []; }
}
let lost = 0;
/** How many old ones had to go because the browser had no room, since the page opened. */
export const lostJobs = () => lost;
function write(list: Finished[]) {
  // A full or closed store costs the oldest ones, never the page.
  for (let some = list; ; some = some.slice(0, -1)) {
    try { localStorage.setItem(KEY, JSON.stringify(some)); lost += list.length - some.length; return some; } catch { if (!some.length) return some; }
  }
}
export const keepJob = (job: Finished) => write(withJob(pastJobs(), job));
export const dropJob = (at: number) => { lost = 0; return write(pastJobs().filter((job) => job.at !== at)); };
