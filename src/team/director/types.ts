import type { Maker, Role, Tier } from "../staff";
import type { Job } from "../jobs";
import type { Draft, Output } from "../outputs";
import type { Spend, Step } from "../cost";
import type { Look } from "../../content/looks";
import type { Back } from "../library/ask";

export type Face = "up" | "down" | "left" | "right";
export type Actor = {
  id: Role; x: number; y: number; face: Face; step: number; hidden: boolean; paper: boolean;
  say: string; busy: string; done: number;
  /** Held up: by someone else's work, or by a mistake. Shown over their head. */
  mood: "" | "waiting" | "fixing"; waitsFor: string;
};
export type Bar = { who: Role; from: number; to: number | null; kind: "work" | "fix" | "check" | "plan" | "wait"; label: string };
export type Line = { id: number; /** In office seconds since the job came in. */ at: number; kind: "run" | "pass" | "ok" | "bad" | "note"; who: Role; to?: Role; text: string };
export type Status = "todo" | "waiting" | "doing" | "checking" | "fixing" | "done";
/** The task board. `final` in `status` is the lead’s own part: putting it all together. */
export type Plan = { job: Job; status: Record<string, Status>; owner: Record<string, Role>; tier: Record<string, Tier>; maker: Record<string, Maker> };
export const FINAL = "final";
/** The talk between you and the lead. It outlives the job; a plan keeps the state it ended in. */
export type Message = { id: number; from: "you" | "lead"; text: string; plan?: Plan };
export type Phase = "idle" | "planning" | "asking" | "working" | "merging" | "done";
/** A piece of work that keeps failing, and waits while the others carry on. `next` is when it tries again by itself, in Date.now() time: 0 while it is trying, null when only you can help. */
export type Stuck = { id: number; who: Role; part: string | null; step: Step; reason: string; next: number | null; /** The money for this job is used up, and only a yes to more of it helps. */ capped?: boolean };
export type View = { phase: Phase; plan: Plan | null; bars: Bar[]; time: number; lines: Line[]; chat: Message[]; away: Role[]; live: boolean; look: Look; striking: boolean; paused: boolean; models: Record<Role, Tier>; makers: Record<Role, Maker>;
  /** Makers there is a key for. The demo pretends to have them all. */
  ready: readonly Maker[];
  /** Every call to a model since the page opened, and the number of the job on the floor. */
  spends: Spend[]; job: number;
  stuck: Stuck[];
  /** Dollars one job may cost before everybody waits for you, or null without a limit. */
  cap: number | null;
  /** What the lead wants to know before a job starts, or why it cannot be done here. */
  back: Back | null };
/** Is anyone stuck on this part, its maker or the checker? */
export const isStuck = (view: View, part: string) => view.stuck.some((item) => item.part === part);
/** One piece of paper on the table. */
export type Paper = { draft: Draft | null; output: Output | null; missed: string;
  /** You wrote on it. */
  mine?: boolean };
