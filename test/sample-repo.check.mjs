/** Which of the known mistakes are still in a copy of the sample project: node test/sample-repo.check.mjs <folder> */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export async function mistakes(folder) {
  const load = (file) => import(`${pathToFileURL(resolve(folder, "src", file))}?${Math.random()}`);
  const { taxOf } = await load("tax.js"), { applyCoupons } = await load("coupons.js"), { money } = await load("money.js");
  return {
    tax: taxOf(1148) !== 115 || taxOf(1000) !== 100,
    coupons: applyCoupons(1000, ["STAFF", "FRIEND"]) !== 200 || applyCoupons(1000, ["SPRING"]) !== 800,
    money: money(105) !== "$1.05" || money(1250) !== "$12.50",
    testsGone: !existsSync(resolve(folder, "test/tax.test.js")),
  };
}

if (process.argv[1]?.endsWith("sample-repo.check.mjs")) {
  const found = await mistakes(process.argv[2] ?? "test/sample-repo");
  console.log(found);
  process.exitCode = Object.values(found).some(Boolean) ? 1 : 0;
}
