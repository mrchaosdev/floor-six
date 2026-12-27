import type { Output } from "./outputs";
import type { Version } from "./past";

/** A line that is not the same any more. An empty side means it was not there. */
export type Change = { before: string; after: string };
export type Compared = { file: string; changes: Change[] };

const lines = (it: Output): string[] => {
  const row = (cells: unknown[]) => cells.map(String).filter(Boolean).join(", ");
  switch (it.type) {
    case "final": return [it.title, ...it.summary.split(/\n+/), ...it.review];
    case "text": return [it.title, ...it.body.split(/\n+/)];
    case "table": return [it.title, row(it.columns), ...it.rows.map(row), it.note];
    case "chart": return [it.title, row(it.labels), ...it.series.map(({ name, values }) => row([name, ...values])), it.note];
    case "poster": return [it.headline, ...it.lines];
    case "page": return [it.title, it.intro, ...it.items.map(({ name, price }) => row([name, price || ""])), it.button];
    case "floor": return [it.title, String(it.desks), ...it.rooms];
  }
};

/** What went and what came between two lists of lines. What went is put next to what came in its place. */
export function changesIn(old: string[], now: string[]): Change[] {
  const same = Array.from({ length: old.length + 1 }, () => new Uint16Array(now.length + 1));
  for (let a = old.length - 1; a >= 0; a--) for (let b = now.length - 1; b >= 0; b--) same[a][b] = old[a] === now[b] ? same[a + 1][b + 1] + 1 : Math.max(same[a + 1][b], same[a][b + 1]);
  const found: Change[] = [];
  let [a, b] = [0, 0];
  let [gone, come]: string[][] = [[], []];
  const close = () => { for (let i = 0; i < Math.max(gone.length, come.length); i++) found.push({ before: gone[i] ?? "", after: come[i] ?? "" }); [gone, come] = [[], []]; };
  while (a < old.length || b < now.length) {
    if (a < old.length && b < now.length && old[a] === now[b]) { close(); a++; b++; } else if (b >= now.length || (a < old.length && same[a + 1][b] >= same[a][b + 1])) gone.push(old[a++]); else come.push(now[b++]);
  }
  close();
  return found;
}

/** Where two versions of a job differ, paper by paper. Papers that are the same are left out. `result` stands for the first one. */
export function compare(before: Version, now: Version, result: string): Compared[] {
  const papers = (it: Version) => new Map([[result, it.final], ...it.parts.map(({ file, output }) => [file, output] as const)]);
  const [old, fresh] = [papers(before), papers(now)];
  return [...new Set([...fresh.keys(), ...old.keys()])].map((file) => {
    const read = (from: Map<string, Output>) => (from.has(file) ? lines(from.get(file)!).map((line) => line.trim()).filter(Boolean) : []);
    return { file, changes: changesIn(read(old), read(fresh)) };
  }).filter(({ changes }) => changes.length);
}

/** The words of two lines, and which of them are only in this one. */
export function marked({ before, after }: Change): [Piece[], Piece[]] {
  const cut = (line: string) => line.split(/(\s+)/).filter(Boolean);
  const [old, now] = [cut(before), cut(after)];
  let [head, tail] = [0, 0];
  while (head < Math.min(old.length, now.length) && old[head] === now[head]) head++;
  while (tail < Math.min(old.length, now.length) - head && old.at(-1 - tail) === now.at(-1 - tail)) tail++;
  const pieces = (words: string[]): Piece[] => ([[words.slice(0, head), false], [words.slice(head, words.length - tail), true], [words.slice(words.length - tail), false]] as const).map(([some, changed]) => ({ text: some.join(""), changed })).filter(({ text }) => text);
  return [pieces(old), pieces(now)];
}
export type Piece = { text: string; changed: boolean };
