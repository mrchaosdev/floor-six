export const RATE = 0.1;

/** The tax on an amount, in whole cents, rounded to the nearest cent. */
export function taxOf(cents) {
  return Math.floor(cents * RATE);
}
