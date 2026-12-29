import type { Agent, AskAnswer, EventBody, Plan } from "../wire.ts";

export type Lang = "vi" | "en";
type Files = Record<string, string | null>;
/** What happens, and how long after the thing before it. `gate` waits for the person. */
export type Beat = {
  wait?: number; agent?: string; body?: EventBody; gate?: "approve" | string;
  /** The files of this agent from here on. */
  files?: Files;
};
export type Cast = Record<string, Omit<Agent, "state" | "doing" | "waitsFor" | "spend" | "skills">>;

const COUPONS = "src/coupons.js", TAX = "src/tax.js", MONEY = "src/money.js", COUPON_TEST = "test/coupons.test.js", MONEY_TEST = "test/money.test.js";
const HEAD = `/** Coupons that can be used together. \`off\` is a share of what is left to pay. */
export const COUPONS = {
  SPRING: { off: 0.2 },
  FRIEND: { off: 0.5 },
  STAFF: { off: 0.6 },
};

/** What is left to pay after every coupon, in whole cents. */
export function applyCoupons(cents, codes) {
`;
/** The first try only hides the mistake: the total stops at zero, but the second coupon is still taken from the full price. */
export const COUPONS_1 = `${HEAD}  let left = cents;
  for (const code of codes) {
    left -= Math.round(cents * COUPONS[code].off);
  }
  return Math.max(left, 0);
}
`;
export const COUPONS_2 = `${HEAD}  let left = cents;
  for (const code of codes) {
    left -= Math.round(left * COUPONS[code].off);
  }
  return left;
}
`;
export const TEST_1 = `import assert from "node:assert/strict";
import { test } from "node:test";
import { applyCoupons } from "../src/coupons.js";

test("two coupons never go below zero", () => {
  assert.ok(applyCoupons(1000, ["STAFF", "FRIEND"]) >= 0);
});
`;
export const TEST_2 = `${TEST_1}
test("the second coupon counts from what is left", () => {
  assert.equal(applyCoupons(1000, ["STAFF", "FRIEND"]), 200);
});
`;
const TAX_1 = `export const RATE = 0.1;

/** The tax on an amount, in whole cents, rounded to the nearest cent. */
export function taxOf(cents) {
  return Math.round(cents * RATE);
}
`;
export const MONEY_1 = `/** 1250 becomes "$12.50". */
export function money(cents) {
  return \`$\${Math.floor(cents / 100)}.\${String(cents % 100).padStart(2, "0")}\`;
}
`;
export const MONEY_TEST_1 = `import assert from "node:assert/strict";
import { test } from "node:test";
import { money } from "../src/money.js";

test("writes dollars and cents", () => {
  assert.equal(money(1250), "$12.50");
});

test("keeps the zero in front of a few cents", () => {
  assert.equal(money(105), "$1.05");
});
`;

export const cast: Cast = {
  hai: { id: "hai", name: "Anh Hai", role: "lead", model: "claude-opus-5-6", part: null },
  teo: { id: "teo", name: "Tèo", role: "coder", model: "claude-sonnet-5-6", part: "coupons" },
  tun: { id: "tun", name: "Tủn", role: "coder", model: "claude-sonnet-5-6", part: "tax" },
  ti: { id: "ti", name: "Tí", role: "coder", model: "claude-haiku-5-5", part: "money" },
  bom: { id: "bom", name: "Bờm", role: "checker", model: "claude-sonnet-5-6", part: "check" },
};

export const task = (lang: Lang) => (lang === "vi" ? "Tổng tiền sai khi dùng hai mã giảm giá. Sửa và thêm test." : "The total is wrong when two coupons are used. Fix it and add tests.");

export function planOf(lang: Lang): Plan {
  const say = (vi: string, en: string) => (lang === "vi" ? vi : en);
  return {
    version: 1,
    why: say("Ba chỗ sai nằm ở ba file khác nhau, nên ba người làm cùng lúc được. Bờm kiểm tra sau cùng.", "The three mistakes are in three different files, so three can work at once. Bờm checks at the end."),
    parts: [
      { id: "coupons", title: say("Sửa mã giảm giá", "Fix the coupons"), brief: say("Mã thứ hai phải tính trên số tiền còn lại.", "The second coupon counts from what is left to pay."), agent: "teo", files: [COUPONS, COUPON_TEST], after: [], done: say("Hai mã cùng lúc ra đúng số, có test", "Two coupons give the right amount, with a test"), estimate: 0.04 },
      { id: "tax", title: say("Làm tròn thuế", "Round the tax"), brief: say("Thuế đang bị làm tròn xuống.", "The tax is rounded down."), agent: "tun", files: [TAX], after: [], done: say("Test thuế xanh", "The tax test is green"), estimate: 0.02 },
      { id: "money", title: say("Viết đúng số tiền", "Write amounts right"), brief: say("$1.05 đang hiện thành $1.5.", "$1.05 shows as $1.5."), agent: "ti", files: [MONEY, MONEY_TEST], after: [], done: say("105 xu ra $1.05, có test", "105 cents gives $1.05, with a test"), estimate: 0.01 },
      { id: "check", title: say("Kiểm tra", "Check"), brief: say("Đọc bản sửa, tự chạy test, thử thêm trường hợp khó.", "Read the changes, run the tests, try the hard cases."), agent: "bom", files: [], after: ["coupons", "tax", "money"], done: say("Không còn trường hợp nào sai", "No case is wrong any more"), estimate: 0.03 },
    ],
  };
}

export const INSTALL = "npm install decimal.js";

/** One job from start to end: a plan, three at work, a question, one part sent back, and everything put together. */
export function story(lang: Lang): Beat[] {
  const say = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const waiting: Record<string, string[]> = { bom: ["teo", "tun", "ti"] };
  const usd: Record<string, number> = { hai: 0.018, teo: 0.012, tun: 0.007, ti: 0.003, bom: 0.011 };
  const turns: Record<string, number> = {};
  /** The state of an agent. Every turn costs something. */
  const is = (id: string, state: Agent["state"], doing: string, wait = 500, waitsFor: string[] = []): Beat => {
    const n = (turns[id] = (turns[id] ?? 0) + (state === "waiting" ? 0 : 1));
    return { wait, agent: id, body: { kind: "agent", agent: { ...cast[id], state, doing, waitsFor, skills: [], spend: { input: 2100 * n, cached: 900 * n, output: 310 * n, usd: Number((usd[id] * n).toFixed(3)) } } } };
  };
  const steps: Record<string, number> = {};
  const step = (id: string, tool: string, title: string, wait = 700, detail: string | null = null): Beat => ({ wait, agent: id, body: { kind: "step", step: { n: (steps[id] = (steps[id] ?? 0) + 1), tool, title, state: "ok", detail } } });
  let runs = 0;
  const run = (id: string, command: string, passed: boolean, text: string[], test = true, wait = 900): Beat[] => {
    const one = { id: `c${++runs}`, command, cwd: `floors/j1-${id}`, test };
    return [
      { wait, agent: id, body: { kind: "run", run: { ...one, state: "running", code: null } } },
      ...text.map((line): Beat => ({ wait: 180, agent: id, body: { kind: "output", run: one.id, text: `${line}\n` } })),
      { wait: 250, agent: id, body: { kind: "run", run: { ...one, state: passed ? "passed" : "failed", code: passed ? 0 : 1 } } },
    ];
  };
  const green = (name: string) => `\x1b[32m✔\x1b[0m ${name}`, red = (name: string) => `\x1b[31m✖\x1b[0m ${name}`;
  const changed = (id: string, files: Files, version: number, counts: [string, "added" | "changed", number, number][]): Beat => ({ wait: 400, agent: id, files, body: { kind: "files", version, files: counts.map(([path, mark, added, removed]) => ({ path, mark, added, removed })) } });
  const checkpoint = (id: string, n: number, path: string): Beat => ({ wait: 100, agent: id, body: { kind: "checkpoint", n, title: say(`Trước khi sửa ${path}`, `Before ${path}`) } });

  return [
    is("hai", "thinking", say("Đọc dự án", "Reading the project"), 600),
    step("hai", "read", "README.md"), step("hai", "read", COUPONS), step("hai", "read", TAX, 400), step("hai", "read", MONEY, 400),
    { wait: 900, body: { kind: "plan", plan: planOf(lang) } },
    is("hai", "waiting", say("Chờ bạn duyệt", "Waiting for you"), 100),
    { gate: "approve" },
    is("hai", "waiting", "", 100, ["teo", "tun", "ti", "bom"]),
    is("teo", "working", COUPONS, 300), is("tun", "working", TAX, 250), is("ti", "working", MONEY, 250), is("bom", "waiting", "", 100, waiting.bom),
    step("teo", "read", COUPONS), step("tun", "read", TAX, 300), step("ti", "read", MONEY, 300),
    checkpoint("tun", 1, TAX), step("tun", "edit", TAX),
    changed("tun", { [TAX]: TAX_1 }, 1, [[TAX, "changed", 1, 1]]),
    checkpoint("teo", 2, COUPONS), step("teo", "edit", COUPONS),
    changed("teo", { [COUPONS]: COUPONS_1, [COUPON_TEST]: TEST_1 }, 1, [[COUPONS, "changed", 1, 1], [COUPON_TEST, "added", 7, 0]]),
    ...run("tun", "npm test", true, [green("ten percent"), green("rounds to the nearest cent"), "pass 5", "fail 0"]),
    is("tun", "done", say("Test xanh", "Tests are green"), 300),
    is("teo", "asking", INSTALL, 400),
    { wait: 100, agent: "teo", body: { kind: "ask", ask: { id: "q1", command: INSTALL, cwd: "floors/j1-teo", why: say("Em muốn tính bằng số thập phân cho chắc.", "I want to calculate with decimals to be sure."), risk: say("Cài phần mềm từ internet.", "Installs software from the internet.") } } },
    checkpoint("ti", 3, MONEY), step("ti", "edit", MONEY),
    changed("ti", { [MONEY]: MONEY_1, [MONEY_TEST]: MONEY_TEST_1 }, 1, [[MONEY, "changed", 1, 1], [MONEY_TEST, "changed", 4, 0]]),
    ...run("ti", "node --test test/money.test.js", true, [green("writes dollars and cents"), green("keeps the zero in front of a few cents"), "pass 2", "fail 0"]),
    is("ti", "done", say("Test xanh", "Tests are green"), 300),
    { gate: "q1" },
    is("teo", "working", COUPONS, 300),
    ...run("teo", "node --test test/coupons.test.js", true, [green("two coupons never go below zero"), "pass 1", "fail 0"]),
    is("teo", "waiting", say("Chờ Bờm kiểm tra", "Waiting for Bờm"), 300, ["bom"]),
    is("bom", "working", say("Kiểm tra", "Checking"), 400), step("bom", "read", COUPONS), step("bom", "read", COUPON_TEST, 500),
    ...run("bom", "node -e \"…applyCoupons(1000, ['STAFF', 'FRIEND'])\"", false, [red(say("ra 0, đúng ra phải là 200", "gives 0, should be 200"))], false),
    { wait: 500, agent: "bom", body: { kind: "review", review: { part: "coupons", round: 1, passed: false, notes: [{ path: COUPONS, line: 14, text: say("Vẫn trừ trên giá gốc. Chặn ở 0 chỉ che lỗi đi: 10 đô với STAFF và FRIEND phải còn 2 đô.", "Still taken from the full price. Stopping at 0 only hides it: $10 with STAFF and FRIEND should leave $2.") }] } } },
    is("bom", "waiting", "", 200, ["teo"]),
    is("teo", "working", COUPONS, 500), checkpoint("teo", 4, COUPONS), step("teo", "edit", COUPONS),
    changed("teo", { [COUPONS]: COUPONS_2, [COUPON_TEST]: TEST_2 }, 2, [[COUPONS, "changed", 1, 1], [COUPON_TEST, "added", 11, 0]]),
    ...run("teo", "node --test test/coupons.test.js", true, [green("two coupons never go below zero"), green("the second coupon counts from what is left"), "pass 2", "fail 0"]),
    is("teo", "done", say("Đã sửa theo góp ý", "Changed as asked"), 300),
    is("bom", "working", say("Kiểm tra lại", "Checking again"), 400), step("bom", "read", COUPONS),
    ...["coupons", "tax", "money"].map((part): Beat => ({ wait: 450, agent: "bom", body: { kind: "review", review: { part, round: part === "coupons" ? 2 : 1, passed: true, notes: [] } } })),
    ...["coupons", "tax", "money"].flatMap((part): Beat[] => [{ wait: 300, body: { kind: "merge", merge: { part, state: "running", conflicts: [] } } }, { wait: 400, body: { kind: "merge", merge: { part, state: "clean", conflicts: [] } } }]),
    ...run("bom", "npm test", true, [green("adds up the goods"), green("takes one coupon off"), green("two coupons never go below zero"), green("the second coupon counts from what is left"), green("keeps the zero in front of a few cents"), green("rounds to the nearest cent"), "pass 8", "fail 0"]),
    is("bom", "done", say("Cả 8 test xanh", "All 8 tests are green"), 300), is("hai", "done", say("Gộp xong", "Put together"), 200),
    { wait: 300, body: { kind: "summary", version: 1, text: say("Đã sửa ba lỗi: mã thứ hai tính trên số tiền còn lại, thuế làm tròn tới xu gần nhất, $1.05 không còn hiện thành $1.5. Thêm ba test, cả 8 đều xanh. Bờm trả lại một lần vì bản đầu chỉ che lỗi.", "Three mistakes are fixed: the second coupon counts from what is left, tax is rounded to the nearest cent, and $1.05 no longer shows as $1.5. Three tests were added, all 8 are green. Bờm sent one part back because the first try only hid the mistake.") } },
  ];
}

/** Which question a gate waits for, and what the person may say. */
export type Answers = Map<string, AskAnswer>;
