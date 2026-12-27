import { plain } from "./ansi.ts";
import { problemsIn } from "./problems.ts";

export type Test = { name: string; passed: boolean; /** What came out and what should have. */ got?: [string, string]; path?: string; line?: number };
/** What the tests of the project said the last time the person ran them, in any terminal. */
export type Tested = { at: number; tests: Test[] };

/** One line for each test, the way Node, Vitest, Jest, cargo, pytest and Go write it. */
const LINES: [RegExp, name: number, word: number][] = [
  [/^\s*(✔|✓|√|✖|✕|×)\s+(.+?)(?:\s+\(?[\d.]+ ?m?s\)?)?$/, 2, 1],
  [/^\s*(ok|not ok) \d+ - (.+?)(?: # .*)?$/, 2, 1],
  [/^test (\S+) \.\.\. (ok|FAILED)$/, 1, 2],
  [/^(\S+::\S+) (PASSED|FAILED)/, 1, 2],
  [/^\s*--- (PASS|FAIL): (\S+)/, 2, 1],
];
const GOOD = new Set(["✔", "✓", "√", "ok", "PASSED", "PASS"]);
const GOT = /^\s*(.{1,60}?) !== (.{1,60}?)\s*$/;

/** Every test in what a test command printed. The second time a failed one comes up, it says why. */
export function testsIn(output: string): Test[] {
  const tests = new Map<string, Test>();
  let last: Test | null = null;
  for (const line of plain(output).split(/\r?\n/)) {
    if (/^\s*✖ failing tests:/.test(line)) { last = null; continue; }
    const [hit, name, word] = LINES.flatMap(([pattern, name, word]) => { const hit = line.match(pattern); return hit ? [[hit, name, word] as const] : []; })[0] ?? [];
    if (hit) {
      const one: Test = { ...tests.get(hit[name!]), name: hit[name!], passed: GOOD.has(hit[word!]) };
      tests.set(one.name, one);
      last = one.passed ? null : one;
      continue;
    }
    const got = last && !last.got ? line.match(GOT) : null;
    if (got) last!.got = [got[1], got[2]];
  }
  for (const { text, path, line } of problemsIn(output)) { const one = tests.get(text); if (one && !one.passed) Object.assign(one, { path, line }); }
  return [...tests.values()].sort((a, b) => Number(a.passed) - Number(b.passed));
}

/** Files that hold tests, going by their name. */
export const isTest = (path: string) => /(?:^|\/)(?:tests?|__tests__|spec)\/.+\.\w+$|[._-](?:test|spec)s?\.\w+$|(?:^|\/)test_[^/]+\.py$/i.test(path);
