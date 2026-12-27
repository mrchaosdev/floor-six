import type { NewNote } from "./wire.ts";

type Line = { text: string; line: number };
/** Where a note belongs now: the line that still says the same, the nearest one when there are more. Null when the line is gone. */
export function placeOf({ line, quote }: Pick<NewNote, "line" | "quote">, lines: Line[]): number | null {
  if (line === null) return null;
  if (quote === null) return lines.some((one) => one.line === line) ? line : null;
  const near = (same: Line[]) => same.reduce<number | null>((best, one) => (best === null || Math.abs(one.line - line) < Math.abs(best - line) ? one.line : best), null);
  // An empty line says nothing, so only its place counts.
  if (!quote.trim()) return lines.find((one) => one.line === line && one.text === quote)?.line ?? null;
  return near(lines.filter(({ text }) => text === quote)) ?? near(lines.filter(({ text }) => text.trim() === quote.trim()));
}
