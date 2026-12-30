import type { Agent, AgentState } from "./wire.ts";
import type { Book } from "./store.ts";

/** Nobody wants to watch a plan that waited for an hour: every pause in the film is at most this long, in milliseconds. */
export const LONGEST = 2500;
/** What somebody was, from here to there. */
export type Span = { from: number; to: number; state: AgentState };
export type MarkKind = "red" | "green" | "back" | "good" | "merged";
/** Something that happened to the work of `agent`. `n` is the line of the log. */
export type Mark = { at: number; n: number; agent: string; kind: MarkKind; text: string };
export type Lane = { agent: Agent; spans: Span[]; doings: { at: number; text: string }[] };
/** A job as something to watch. `times` says when each line of the log comes. */
export type Film = { length: number; times: number[]; lanes: Lane[]; marks: Mark[] };

/** The log holds everything that happened, so the film is made of nothing else. */
export function filmOf({ log, agents }: Book): Film {
  const times: number[] = [], lanes = new Map<string, Lane>(), marks: Mark[] = [];
  let time = 0, parts: { id: string; title: string; agent: string }[] = [];
  log.forEach(({ at, agent, body }, n) => {
    // The clock of a computer may be set back in between.
    if (n) time += Math.min(LONGEST, Math.max(0, at - log[n - 1].at));
    times.push(time);
    if (body.kind === "plan") parts = body.plan.parts;
    // Who makes the plan takes steps before anybody says that they are there.
    const early = body.kind === "step" && !lanes.has(agent ?? "") && agents.find(({ id }) => id === agent);
    const news = body.kind === "agent" ? body.agent : early ? { ...early, state: "thinking" as const, doing: "" } : null;
    if (news) {
      const { id, state, doing } = news;
      const lane = lanes.get(id) ?? { agent: agents.find((one) => one.id === id) ?? news, spans: [], doings: [] };
      lanes.set(id, lane);
      const last = lane.spans.at(-1);
      if (last) last.to = time;
      if (last?.state !== state) lane.spans.push({ from: time, to: time, state });
      if (lane.doings.at(-1)?.text !== doing) lane.doings.push({ at: time, text: doing });
    }
    const mark = (who: string | null | undefined, kind: MarkKind, text: string) => { if (who) marks.push({ at: time, n, agent: who, kind, text }); };
    if (body.kind === "run" && body.run.test && (body.run.state === "passed" || body.run.state === "failed")) mark(agent, body.run.state === "passed" ? "green" : "red", body.run.command);
    // It is shown with who wrote the part, not with who looked at it.
    if (body.kind === "review") { const part = parts.find(({ id }) => id === body.review.part); mark(part?.agent, body.review.passed ? "good" : "back", part?.title ?? body.review.part); }
    if (body.kind === "merge" && body.merge.state === "clean") { const part = parts.find(({ id }) => id === body.merge.part); mark(part?.agent, "merged", part?.title ?? body.merge.part); }
  });
  for (const { spans } of lanes.values()) spans.at(-1)!.to = time;
  return { length: Math.max(1, time), times, lanes: [...lanes.values()], marks };
}

/** The last thing that was there at `time`, or nothing before the first one. */
export const until = <T>(all: T[], time: number, when: (one: T) => number): T | undefined => all.findLast((one) => when(one) <= time);
/** How many lines of the log have come by then. */
export function linesAt({ times }: Film, time: number) {
  let low = 0, high = times.length;
  while (low < high) { const middle = (low + high) >> 1; if (times[middle] <= time) low = middle + 1; else high = middle; }
  return low;
}
