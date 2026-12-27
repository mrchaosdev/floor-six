import { money } from "./money.js";

/** One line for each amount, in the order they are printed. */
const LINES = [
  ["Goods", (sum) => sum.goods],
  ["Discount", (sum) => sum.discount],
  ["Tax", (sum) => sum.tax],
  ["To pay", (sum) => sum.toPay],
];

export function receipt(sum) {
  return LINES.map(([name, of]) => `${name.padEnd(10)}${money(of(sum)).padStart(10)}`).join("\n");
}
