import type { Output } from "./outputs";
import type { Finished } from "./past";

/** Where a piece of text sits inside a finished job. */
export type Path = (string | number)[];
/** What the team leaves for you to fill in. */
export const BLANK = "…";
const GAP = /…|\.{3,}|_{3,}/;
/** The text and the gaps in it, by turns: every odd piece is a gap. */
export const pieces = (text: string) => text.split(new RegExp(`(${GAP.source})`));
export const paragraphs = (text: string) => text.split(/\n{2,}/);

/** The same job with one piece of text written over. With `para` only that paragraph of it. */
export function write(job: Finished, path: Path, text: string, para?: number): Finished {
  const put = (at: unknown, [step, ...rest]: Path): unknown => {
    if (step === undefined) return para === undefined || typeof at !== "string" ? text : paragraphs(at).map((old, i) => (i === para ? text : old)).join("\n\n");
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
