/** 1250 becomes "$12.50". */
export function money(cents) {
  return `$${Math.floor(cents / 100)}.${cents % 100}`;
}
