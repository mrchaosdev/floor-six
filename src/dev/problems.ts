import { plain } from "./ansi.ts";

export type Problem = { path: string; line: number; column: number | null; text: string; level: "error" | "warning"; /** What said so: a command, or a person. */ from: string };
type Found = Omit<Problem, "from">;

const FILE = String.raw`((?:[A-Za-z]:)?[^\s:()'"]*[^\s:()'"\\/]\.[A-Za-z][A-Za-z0-9]{0,7})`;
/** TypeScript: `src/a.ts(3,5): error TS2322: text` and `src/a.ts:3:5 - error TS2322: text`. Also gcc, clang, mypy, eslint in unix style. */
const ONE = new RegExp(String.raw`^\s*${FILE}(?:\((\d+),(\d+)\)|:(\d+)(?::(\d+))?)(?::|\s+-)\s+(?:fatal )?(error|warning|warn)\b:?\s*(.*)$`, "i");
/** Rust: `error[E0308]: text`, and the place two lines further down. */
const RUST = /^(error|warning)(?:\[\w+\])?: (.+)$/, ARROW = new RegExp(String.raw`^\s*--> ${FILE}:(\d+):(\d+)`);
/** eslint: the file on a line of its own, then `  3:5  error  text  rule`. */
const ALONE = new RegExp(String.raw`^${FILE}$`), UNDER = /^\s+(\d+):(\d+)\s+(error|warning)\s+(.+?)(?:\s{2,}\S+)?$/;
/** A test that fails, and the first line of ours in what follows. */
const RED = /^\s*(?:✖|✕|×|not ok \d+ -|FAIL|FAILED|●)\s+(.+?)(?:\s+\([\d.]+m?s\))?$/;
const TRACE = new RegExp(String.raw`(?:\(|at |File "|location: ')(?:file:\/\/\/?)?((?:[A-Za-z]:)?[^\s:()'"]+\.[A-Za-z]\w{0,5})(?::(\d+)(?::(\d+))?|", line (\d+))`);

const level = (word: string) => (/^warn/i.test(word) ? "warning" as const : "error" as const);
const clean = (path: string) => path.replaceAll("\\", "/").replace(/^\.\//, "");

/** Everything in the output of tests, type checks and lints that names a file and a line. */
export function problemsIn(output: string): Found[] {
  const found: Found[] = [];
  let rust: { word: string; text: string } | null = null, file = "", test = "";
  for (const line of plain(output).split(/\r?\n/)) {
    const one = line.match(ONE);
    if (one) { found.push({ path: clean(one[1]), line: Number(one[2] ?? one[4]), column: Number(one[3] ?? one[5]) || null, level: level(one[6]), text: one[7] }); continue; }
    const error = line.match(RUST);
    if (error) { rust = { word: error[1], text: error[2] }; continue; }
    const arrow = rust && line.match(ARROW);
    if (rust && arrow) { found.push({ path: clean(arrow[1]), line: Number(arrow[2]), column: Number(arrow[3]), level: level(rust.word), text: rust.text }); rust = null; continue; }
    const under = file && line.match(UNDER);
    if (under) { found.push({ path: file, line: Number(under[1]), column: Number(under[2]), level: level(under[3]), text: under[4] }); continue; }
    file = clean(line.trim().match(ALONE)?.[1] ?? (line.trim() ? "" : file));
    // Node says this above the ones that failed, and it is not the name of one.
    const red = /^\s*✖ failing tests:/.test(line) ? null : line.match(RED);
    if (red) { test = red[1]; continue; }
    const trace = test && !/node_modules|node:internal|^test at /.test(line) ? line.match(TRACE) : null;
    if (trace) { found.push({ path: clean(trace[1]), line: Number(trace[2] ?? trace[4] ?? 1), column: Number(trace[3]) || null, level: "error", text: test }); test = ""; }
  }
  const seen = new Set<string>();
  return found.filter(({ path, line, text }) => { const key = `${path}:${line}:${text}`; return seen.has(key) ? false : Boolean(seen.add(key)); });
}
