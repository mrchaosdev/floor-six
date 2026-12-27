import type { Output } from "./outputs";
import type { Finished } from "./past";

/** Where a piece of text sits inside a finished job. */
export type Path = (string | number)[];
/** What the team leaves for you to fill in, with the words that say what belongs there. */
export const BLANK = "…";
const GAP = /…(?: ghi (?:địa chỉ|ngày|giờ)| add the (?:address|date|time))?|\.{3,}|_{3,}/;
/** The text and the gaps in it, by turns: every odd piece is a gap. */
export const pieces = (text: string) => text.split(new RegExp(`(${GAP.source})`));
const NEXT = "\n\n";
/** One empty line between paragraphs, everywhere. From then on a paragraph you empty keeps its place, and the ones after it keep theirs. */
export function tidy(job: Finished): Finished {
  const neat = (text: string) => text.trim().split(/\n{2,}/).join(NEXT);
  const sheet = (it: Output): Output => (it.type === "final" ? { ...it, summary: neat(it.summary) } : it.type === "text" ? { ...it, body: neat(it.body) } : it);
  return { ...job, final: sheet(job.final), parts: job.parts.map((part) => ({ ...part, output: sheet(part.output) })) };
}

/** The same job, tidied before, with one piece of text written over. With `para` only that paragraph of it. */
export function write(job: Finished, path: Path, text: string, para?: number): Finished {
  const put = (at: unknown, [step, ...rest]: Path): unknown => {
    if (step === undefined) return para === undefined || typeof at !== "string" ? text : at.split(NEXT).map((old, i) => (i === para ? text : old)).join(NEXT);
    if (Array.isArray(at)) return at.map((item, i) => (i === step ? put(item, rest) : item));
    return at && typeof at === "object" ? { ...at, [step]: put((at as Record<string, unknown>)[step], rest) } : at;
  };
  return { ...(put(job, path) as Finished), edited: true };
}

const texts = (it: Output): string[] => {
  switch (it.type) {
    case "final": return [it.title, it.summary];
    case "text": return [it.title, it.body];
    case "table": return [it.title, ...it.columns, ...it.rows.flat(), it.note];
    case "chart": return [it.title, it.note];
    case "poster": return [it.headline, ...it.lines];
    case "page": return [it.title, it.intro, ...it.items.map(({ name }) => name)];
    case "floor": return [it.title, ...it.rooms];
  }
};
/** How many gaps are left. */
export const blanks = ({ final, parts }: Pick<Finished, "final" | "parts">) => [final, ...parts.map(({ output }) => output)].flatMap(texts).reduce((sum, text) => sum + (pieces(String(text ?? "")).length - 1) / 2, 0);
