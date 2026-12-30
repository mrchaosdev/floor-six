import type { Lang } from "./story.ts";

/** The answers that were written beforehand, for the mistakes of the sample project: what is wrong, and what belongs there. */
const REPAIRS = [
  ["Math.floor(cents * RATE)", "Math.round(cents * RATE)"],
  ["Math.round(cents * COUPONS[code].off)", "Math.round(left * COUPONS[code].off)"],
  ["${cents % 100}`", "${String(cents % 100).padStart(2, \"0\")}`"],
] as const;

/** The chosen lines without their mistake, or nothing when none of the known ones is in them. */
export function repaired(lines: string): string | null {
  const next = REPAIRS.reduce((text, [wrong, right]) => text.replace(wrong, () => right), lines);
  return next === lines ? null : next;
}

export const RECORDED = { vi: "bản ghi", en: "recording" } as const satisfies Record<Lang, string>;
export const UNKNOWN = {
  vi: "Bản diễn thử chỉ có câu trả lời cho lỗi có sẵn. Thử ở src/tax.js, dòng 5.",
  en: "The demo only has answers for the mistakes that are in there. Try line 5 of src/tax.js.",
} as const satisfies Record<Lang, string>;
