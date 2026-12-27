/** Coupons that can be used together. `off` is a share of what is left to pay. */
export const COUPONS = {
  SPRING: { off: 0.2 },
  FRIEND: { off: 0.5 },
  STAFF: { off: 0.6 },
};

/** What is left to pay after every coupon, in whole cents. */
export function applyCoupons(cents, codes) {
  let left = cents;
  for (const code of codes) {
    left -= Math.round(cents * COUPONS[code].off);
  }
  return left;
}
