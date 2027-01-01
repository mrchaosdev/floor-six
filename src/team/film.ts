import type { Bar, Line, Status } from "./director";
import type { Output } from "./outputs";

/** What happened to the papers of one job, and when, in office seconds. Together with the bars and the commands it is enough to see the run again. */
export type Film = { marks: { at: number; id: string; status: Status }[]; papers: { at: number; id: string; output: Output }[]; backs: { at: number; id: string; problem: string }[] };
export const newFilm = (): Film => ({ marks: [], papers: [], backs: [] });

const last = <T extends { at: number }>(list: T[], now: number, fits: (one: T) => boolean) => list.reduce<T | null>((found, one) => (one.at <= now && fits(one) && (!found || one.at >= found.at) ? one : found), null);
/** One paper as it was at that moment: how far it was, what was on it, and why it lay there again. */
export function paperAt(film: Film, id: string, now: number) {
  const paper = last(film.papers, now, (one) => one.id === id);
  const back = last(film.backs, now, (one) => one.id === id && one.at >= (paper?.at ?? 0));
  return { status: last(film.marks, now, (one) => one.id === id)?.status ?? ("todo" as Status), output: paper?.output ?? null, version: film.papers.filter((one) => one.id === id && one.at <= now).length, problem: back?.problem ?? "" };
}
/** Up to where there is something to see. */
export const lengthOf = (film: Film, bars: Bar[], lines: Line[]) => Math.max(1, ...bars.map(({ from, to }) => to ?? from), ...lines.map(({ at }) => at), ...film.marks.map(({ at }) => at));
/** The next moment something was sent back, or the one before. */
export const jump = (film: Film, now: number, way: 1 | -1): number | null => {
  const all = film.backs.map(({ at }) => at).sort((a, b) => a - b);
  return (way > 0 ? all.find((at) => at > now + 0.05) : all.findLast((at) => at < now - 0.05)) ?? null;
};
