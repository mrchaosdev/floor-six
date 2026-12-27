import { applyCoupons } from "./coupons.js";
import { taxOf } from "./tax.js";

/** Items have a price in cents and a count. */
export function total(items, codes = []) {
  const goods = items.reduce((sum, item) => sum + item.price * item.count, 0);
  const left = applyCoupons(goods, codes);
  const tax = taxOf(left);
  return { goods, discount: goods - left, tax, toPay: left + tax };
}
