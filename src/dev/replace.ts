import type { Hit } from "./wire.ts";

export type Replacing = { q: string; into: string; regex: boolean; case: boolean };

const expand = (into: string, found: RegExpExecArray) => into.replace(/\$(?:(\d{1,2})|\{(\w+)\}|<(\w+)>|([&$]))|\\([nt\\])/g, (all, n?: string, name?: string, named?: string, sign?: string, escaped?: string) => {
  if (escaped) return { n: "\n", t: "\t" }[escaped] ?? "\\";
  if (sign) return sign === "$" ? "$" : found[0];
  return n ? found[Number(n)] ?? "" : found.groups?.[name ?? named ?? ""] ?? all;
});
/** What comes in the place of one match. With an expression, `$1` is its first group. */
export function replaced(match: string, { q, into, regex, case: exact }: Replacing): string {
  if (!regex) return into;
  // The server reads expressions in its own way. What this one cannot read is taken word for word.
  try { const found = new RegExp(`^(?:${q})$`, exact ? "u" : "iu").exec(match); return found ? expand(into, found) : into; } catch { return into; }
}

/** The whole text with every hit replaced. Null when the file is no longer what was searched. */
export function inText(text: string, hits: Hit[], how: Replacing): string | null {
  const old = text.split("\n"), lines = [...old];
  // From the back, so that the places before stay right.
  for (const { line, column, length, text: seen } of [...hits].sort((a, b) => b.line - a.line || b.column - a.column)) {
    if (!old[line - 1]?.startsWith(seen)) return null;
    const now = lines[line - 1];
    lines[line - 1] = now.slice(0, column - 1) + replaced(old[line - 1].slice(column - 1, column - 1 + length), how) + now.slice(column - 1 + length);
  }
  return lines.join("\n");
}
