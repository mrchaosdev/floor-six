import type { AgentState } from "./wire.ts";
import { until, type Film } from "./film.ts";

/** Milliseconds: how long the job itself is in a clip, and how long the numbers stand at the end. */
export const PLAYS = 7000, STANDS = 2600, CLIP = PLAYS + STANDS;
/** How long one crack of the whip takes, and a sign over a head. */
export const SWING = 620, SIGN = 750;

/** Somebody at one moment of the clip. `grown` goes from 0, sown, to 1, in the project. */
export type Actor = { id: string; state: AgentState | null; grown: number; sign: "good" | "bad" | null };
export type Moment = { actors: Actor[]; /** Who the whip is for, and how far it is. */ struck: { id: string; swing: number } | null; back: number; red: number; /** How much of the job is over, from 0 to 1. */ part: number };

/** What there is to see `ms` after the clip began. It only reads the film, so a clip never shows something that did not happen. */
export function momentOf(film: Film, ms: number): Moment {
  const part = Math.max(0, Math.min(1, ms / PLAYS)), time = part * film.length, pace = film.length / PLAYS;
  const past = film.marks.filter(({ at }) => at <= time);
  const bad = past.filter(({ kind }) => kind === "red" || kind === "back");
  /** How long ago in the clip, and not in the job. */
  const since = (at: number) => (time - at) / pace;
  const rows = film.lanes.map(({ agent, spans }) => {
    const mine = past.filter((mark) => mark.agent === agent.id), last = mine.at(-1);
    const all = spans.filter(({ state }) => state === "working"), whole = all.reduce((sum, { from, to }) => sum + to - from, 0), done = all.reduce((sum, { from, to }) => sum + Math.max(0, Math.min(to, time) - from), 0);
    const worked = whole ? done / whole : 0;
    const grown = mine.some(({ kind }) => kind === "merged") ? 1 : mine.some(({ kind }) => kind === "good") ? 0.8 : worked * 0.65;
    const sign = last && since(last.at) < SIGN ? (last.kind === "red" || last.kind === "back" ? "bad" as const : "good" as const) : null;
    return { id: agent.id, state: until(spans, time, ({ from }) => from)?.state ?? null, grown, sign, part: film.marks.some((mark) => mark.agent === agent.id && mark.kind === "merged") };
  });
  // Who leads or checks has no part, so theirs grows with the parts of the others.
  const parts = rows.filter((row) => row.part), share = parts.length ? parts.reduce((sum, { grown }) => sum + grown, 0) / parts.length : part;
  const hit = bad.at(-1), swing = hit ? since(hit.at) / SWING : 1;
  return {
    actors: rows.map(({ part: own, grown, ...row }) => ({ ...row, grown: part >= 1 ? 1 : own ? grown : share })),
    struck: hit && swing < 1 ? { id: hit.agent, swing } : null,
    back: bad.filter(({ kind }) => kind === "back").length, red: bad.filter(({ kind }) => kind === "red").length, part,
  };
}
