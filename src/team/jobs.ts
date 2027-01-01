import type { Output } from "./outputs";
import { isOwn, person, type Kind, type Role, type Tier } from "./staff";

export type Lang = "en" | "vi";
export type Task = {
  id: string; who: Exclude<Role, "lead" | "review">; title: string;
  /** What has to be true before it counts as done. The checker holds it against this. */
  goal: string;
  /** Picked by a live lead when the usual model is too small or too big for it. */
  tier?: Tier;
  /** Names of your own APIs to read before starting. */
  sources?: string[];
  /** Shown at the desk while they are on it. */
  doing: string; file: string; type: Output["type"];
  /** Ids of the tasks this one waits for. */
  needs: string[];
  /** What the lead told them, for a live crew. */
  brief?: string;
};
export type Job = { ask: string; lang: Lang; plan: string; tasks: Task[];
  /** What the lead decided without asking you. */
  assumed: string[];
  /** Money, contracts, law or health: the checker gets the biggest model. */
  careful?: boolean;
};
export type Final = Extract<Output, { type: "final" }>;
export const kindOf = (who: Task["who"]): Kind => (who === "make1" || who === "make2" ? "make" : isOwn(who) ? (person(who).kind as Kind) : who);

/** A part of a sample job, with its answer already written. */
export type Scripted = Task & {
  seconds: number; steps: string[]; output: Output;
  /** A mistake in the first version, as a piece of its JSON, and what the checker says about it. */
  slip?: { note: string; wrong: string; right: string };
};
export type ScriptedJob = Omit<Job, "lang" | "tasks"> & { tasks: Scripted[]; final: Final };

/** What a part rests on besides your request: what its maker read, and what those read whose files it used. */
export function sourcesOf({ tasks }: Pick<Job, "tasks">, id: string, seen = new Set<string>()): string[] {
  const task = tasks.find((item) => item.id === id);
  if (!task || seen.has(id)) return [];
  seen.add(id);
  return [...new Set([...(task.sources ?? []), ...task.needs.flatMap((need) => sourcesOf({ tasks }, need, seen))])];
}
