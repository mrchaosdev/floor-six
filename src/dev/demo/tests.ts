import { COUPONS_1, COUPONS_2, MONEY_1, MONEY_TEST_1, TEST_1, TEST_2 } from "./story.ts";

type Text = Record<string, string>;
type Wrong = [got: string, should: string] | null;

const same = (a: string | undefined, b: string | undefined) => a !== undefined && b !== undefined && a.replace(/\s+/g, "") === b.replace(/\s+/g, "");

/**
 * What `npm test` prints for the sample project. Nothing is run here: it was run on a computer, once for each version of the files that the story knows.
 * `null` when a file was changed into something nobody has run.
 */
export function recordedTests(files: Text, first: Text, name: string): string | null {
  const [cart, coupons, tax, money] = ["src/cart.js", "src/coupons.js", "src/tax.js", "src/money.js"].map((path) => files[path]);
  const taxRight = same(tax, first["src/tax.js"]?.replace("Math.floor", "Math.round")), moneyRight = same(money, MONEY_1);
  const left = same(coupons, first["src/coupons.js"]) ? "-100" : same(coupons, COUPONS_1) ? "0" : same(coupons, COUPONS_2) ? "200" : null;
  if (!same(cart, first["src/cart.js"]) || left === null || !(taxRight || same(tax, first["src/tax.js"])) || !(moneyRight || same(money, first["src/money.js"]))) return null;

  const all: { name: string; path: string; wrong: Wrong }[] = [];
  for (const path of Object.keys(files).filter((one) => /^test\/.+\.test\.js$/.test(one)).sort()) {
    const text = files[path], add = (name: string, wrong: Wrong = null) => all.push({ name, path, wrong });
    if (path === "test/cart.test.js" && same(text, first[path])) { add("adds up the goods"); add("takes one coupon off"); }
    else if (path === "test/coupons.test.js" && (same(text, TEST_1) || same(text, TEST_2))) {
      add("two coupons never go below zero", left === "-100" ? ["false", "true"] : null);
      if (same(text, TEST_2)) add("the second coupon counts from what is left", left === "200" ? null : [left, "200"]);
    } else if (path === "test/money.test.js" && (same(text, first[path]) || same(text, MONEY_TEST_1))) {
      add("writes dollars and cents");
      if (same(text, MONEY_TEST_1)) add("keeps the zero in front of a few cents", moneyRight ? null : ["'$1.5'", "'$1.05'"]);
    } else if (path === "test/tax.test.js" && same(text, first[path])) { add("ten percent"); add("rounds to the nearest cent", taxRight ? null : ["114", "115"]); }
    else return null;
  }

  const green = "\x1b[32m", red = "\x1b[31m", blue = "\x1b[34m", dim = "\x1b[90m", end = "\x1b[0m";
  const time = (n: number) => `${dim}(${(0.61 + n * 0.07).toFixed(2)}ms)${end}`;
  const bad = all.filter(({ wrong }) => wrong);
  const lineOf = ({ path, name }: { path: string; name: string }) => { const lines = files[path].split("\n"); return lines.findIndex((line) => line.includes(`"${name}"`)) + 1; };
  return [
    "", `> ${name}@1.0.0 test`, "> node --test", "",
    ...all.map(({ name, wrong }, n) => `${wrong ? `${red}✖` : `${green}✔`} ${name}${end} ${time(n)}`),
    `${blue}ℹ tests ${all.length}${end}`, `${blue}ℹ pass ${all.length - bad.length}${end}`, `${blue}ℹ fail ${bad.length}${end}`,
    ...(bad.length ? ["", `${red}✖ failing tests:${end}`] : []),
    ...bad.flatMap((one) => ["", `test at ${one.path}:${lineOf(one)}:1`, `${red}✖ ${one.name}${end} ${time(all.indexOf(one))}`, "  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:", "", `  ${one.wrong![0]} !== ${one.wrong![1]}`, "", `      at TestContext.<anonymous> (file:///demo/${name}/${one.path}:${lineOf(one) + 1}:10)`]),
  ].join("\n");
}
