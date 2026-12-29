import type { DiffLine, Eol, FileDiff, GitMark, Hunk } from "./wire.ts";

/** How far apart two changes may be and still share a piece. */
const AROUND = 3;

const split = (text: string) => (text === "" ? [] : text.replace(/\n$/, "").split("\n"));

/** Which lines stay, by Myers: the fewest lines out and in. */
function lines(a: string[], b: string[]): DiffLine[] {
  let top = 0, end = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const x = a.slice(top, a.length - end), y = b.slice(top, b.length - end);
  const out: DiffLine[] = a.slice(0, top).map((text, i) => ({ kind: "same", text, old: i + 1, new: i + 1 }));
  const middle: DiffLine[] = [];
  const max = x.length + y.length;
  const trail: Map<number, number>[] = [];
  let reach = new Map([[1, 0]]);
  // Two texts with nothing in common are not worth the search.
  let found = max === 0 || max > 6000;
  for (let d = 0; d <= max && !found; d++) {
    trail.push(new Map(reach));
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && (reach.get(k - 1) ?? 0) < (reach.get(k + 1) ?? 0)) ? reach.get(k + 1) ?? 0 : (reach.get(k - 1) ?? 0) + 1;
      while (i < x.length && i - k < y.length && x[i] === y[i - k]) i++;
      reach.set(k, i);
      if (i >= x.length && i - k >= y.length) { found = true; break; }
    }
  }
  let i = x.length, j = y.length;
  const add = (kind: DiffLine["kind"]) => {
    if (kind !== "add") i--;
    if (kind !== "del") j--;
    middle.push({ kind, text: kind === "add" ? y[j] : x[i], old: kind === "add" ? null : top + i + 1, new: kind === "del" ? null : top + j + 1 });
  };
  for (let d = trail.length - 1; d >= 0; d--) {
    reach = trail[d];
    const k = i - j;
    const before = k === -d || (k !== d && (reach.get(k - 1) ?? 0) < (reach.get(k + 1) ?? 0)) ? k + 1 : k - 1;
    const from = d === 0 ? 0 : reach.get(before) ?? 0;
    while (i > from && j > from - before && i > 0 && j > 0) add("same");
    if (d > 0) add(before === k + 1 ? "add" : "del");
  }
  while (j > 0) add("add");
  while (i > 0) add("del");
  out.push(...middle.reverse());
  for (let n = end; n > 0; n--) out.push({ kind: "same", text: a[a.length - n], old: a.length - n + 1, new: b.length - n + 1 });
  return out;
}

/** The text with one piece of a change in it, or taken back `out`. Nothing when the text is another one by now. */
export function withPart(text: string, { lines: all, oldStart, newStart }: Hunk, out: boolean): string | null {
  const [gone, come] = [all.filter(({ kind }) => kind !== (out ? "del" : "add")), all.filter(({ kind }) => kind !== (out ? "add" : "del"))];
  const own = split(text), at = Math.max((out ? newStart : oldStart) - 1, 0);
  if (gone.some((line, n) => own[at + n] !== line.text)) return null;
  own.splice(at, gone.length, ...come.map((line) => line.text));
  return own.length ? own.join("\n") + (text.endsWith("\n") || !text ? "\n" : "") : "";
}

/** The difference between two versions of a file. `null` is a file that is not there. */
export function diffOf(path: string, before: string | null, after: string | null): FileDiff | null {
  if (before === after) return null;
  const all = lines(split(before ?? ""), split(after ?? ""));
  const hunks: Hunk[] = [];
  let last = -Infinity;
  all.forEach((line, n) => {
    if (line.kind === "same") return;
    const from = Math.max(n - AROUND, 0);
    if (from > last + AROUND) hunks.push({ oldStart: 0, oldLines: 0, newStart: 0, newLines: 0, lines: all.slice(from, n) });
    else hunks[hunks.length - 1].lines.push(...all.slice(last + 1, n));
    hunks[hunks.length - 1].lines.push(line);
    last = n;
    const next = all.slice(n + 1, n + 1 + AROUND);
    if (next.every(({ kind }) => kind === "same")) { hunks[hunks.length - 1].lines.push(...next); last = n + next.length; }
  });
  for (const hunk of hunks) {
    hunk.oldStart = hunk.lines.find(({ old }) => old !== null)?.old ?? 0;
    hunk.newStart = hunk.lines.find((line) => line.new !== null)?.new ?? 0;
    hunk.oldLines = hunk.lines.filter(({ kind }) => kind !== "add").length;
    hunk.newLines = hunk.lines.filter(({ kind }) => kind !== "del").length;
  }
  const count = (kind: DiffLine["kind"]) => all.filter((line) => line.kind === kind).length;
  const mark: GitMark = before === null ? "added" : after === null ? "deleted" : "changed";
  return { path, from: null, mark, binary: false, added: count("add"), removed: count("del"), hunks };
}

export const eolOf = (text: string): Eol => (/\r\n/.test(text) ? (/(^|[^\r])\n/.test(text) ? "mixed" : "crlf") : "lf");
