import type { Look } from "../looks";

/** The office is the same place in both languages. */
export const BASE = {
  id: "office",
  brand: "Floor Six",
  patience: 3,
  tier: { haiku: "haiku", sonnet: "sonnet", opus: "opus" },
  colors: { "--ink": "#1c3329", "--wall": "#dbe2c3", "--hot": "#e8892b", "--on-hot": "#16271f", "--hot2": "#f4b04a", "--cool": "#8fb48c", "--soft": "#f3e3b3", "--t0": "#17352b", "--t1": "#102820", "--t2": "#3c6453", "--t3": "#67907c", "--t4": "#d0dcc6", "--t5": "#21453a" },
} satisfies Partial<Look>;
