import type { Final, Job, Lang, Task } from "./jobs";
import type { Meter } from "./cost";
import type { Model } from "./staff";
import type { Draft, Output } from "./outputs";

export type Brief = Model & {
  job: Job; task: Task;
  /** Finished work of the agents this one waited for. */
  inputs: { file: string; output: Output }[];
  /** Set when there is a version to change, with what to change about it. */
  previous?: Output; note?: string;
  /** Everything you asked for along the way, so the checker does not undo it. */
  wishes: string[];
};
export type Desk = { step: (command: string) => void; draft: (draft: Draft) => void; progress: (done: number) => void };
export type Heard = { kind: "change"; task: string; note: string } | { kind: "answer"; text: string;
  /** Something to remember with the request, because nobody here can do it. */
  keep?: string } | { kind: "job" } | { kind: "split"; /** The request with the change in it. Without it the change is put behind the old one. */ ask?: string; say?: string;
  /** The same split with the change in it, when you made the split yourself. */
  job?: Job };
/** `seen` says what was looked at, so “good” never covers more than it should. */
export type Verdict = { problem: string | null; seen: string };
export type Parts = { file: string; output: Output }[];

/**
 * Whoever does the thinking. The office only asks these six things and shows what comes back,
 * so to use your own agents, write one of these and pass it to `director.setCrew`.
 * Tell `meter` what every call used, and it shows up on the bill.
 */
export type Crew = {
  live: boolean;
  /** Split a request into parts, or ask one question first when the answer would change them. */
  plan: (ask: string, lang: Lang, how: Model & { mayAsk: boolean }, signal: AbortSignal, meter: Meter) => Promise<Job | { question: string }>;
  /** Hand back a job from before the page closed, so it can go on where it was. */
  resume?: (job: Job) => void;
  /** Do one part, or change it. Report commands and half-finished work as you go. */
  make: (brief: Brief, desk: Desk, signal: AbortSignal, meter: Meter) => Promise<Output>;
  /** Hold one part against its goal and what it was made from. */
  check: (brief: Brief, output: Output, signal: AbortSignal, meter: Meter) => Promise<Verdict>;
  /** Put the parts together. `known` lists what the checker never got fixed. */
  merge: (job: Job, parts: Parts, how: Model & { known: string[]; note?: string }, draft: Desk["draft"], signal: AbortSignal, meter: Meter) => Promise<Final>;
  /** Hold the result against the parts, with fresh eyes. */
  checkFinal: (job: Job, parts: Parts, final: Final, how: Model & { known: string[] }, signal: AbortSignal, meter: Meter) => Promise<Verdict>;
  /** Work out what a message in the middle of a job means. */
  hear: (text: string, job: Job, outputs: Record<string, Output>, how: Model & { started: boolean; done?: boolean }, signal: AbortSignal, meter: Meter) => Promise<Heard>;
};

/** A crew whose texts or connection are only fetched when there is work for it. */
export function onCall(live: boolean, get: () => Promise<Crew>): Crew {
  return {
    live,
    plan: async (...all) => (await get()).plan(...all),
    resume: (job) => { void get().then((crew) => crew.resume?.(job), () => {}); },
    make: async (...all) => (await get()).make(...all),
    check: async (...all) => (await get()).check(...all),
    merge: async (...all) => (await get()).merge(...all),
    checkFinal: async (...all) => (await get()).checkFinal(...all),
    hear: async (...all) => (await get()).hear(...all),
  };
}
