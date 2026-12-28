import { CLASS_ASK, CLASS_LESSONS, type ClassPlan } from "../content/class";
import { pack, placeOf, unpack } from "./share";

const MARK = "#class=";
type Packed = [version: 1, lang: ClassPlan["lang"], lessons: number[], ask: string];

export const toClassLink = ({ lang, lessons, ask }: ClassPlan, at: Pick<Location, "hostname" | "origin" | "pathname"> = location) =>
  placeOf(at) + MARK + pack([1, lang, lessons.map((id) => CLASS_LESSONS.indexOf(id)), ask.trim()] satisfies Packed);

/** Null when the address holds no class, "broken" when it cannot be read. Anyone can write a link, so nothing in it is trusted. */
export function fromClassHash(hash: string): ClassPlan | "broken" | null {
  if (!hash.startsWith(MARK)) return null;
  try {
    const [version, lang, lessons, ask] = unpack(hash.slice(MARK.length)) as Packed;
    if (version !== 1 || (lang !== "vi" && lang !== "en") || !Array.isArray(lessons) || typeof ask !== "string") return "broken";
    if (!lessons.every((n) => Number.isInteger(n) && n >= 0 && n < CLASS_LESSONS.length)) return "broken";
    const plan: ClassPlan = { lang, lessons: CLASS_LESSONS.filter((_, i) => lessons.includes(i)), ask: ask.replace(/\s+/g, " ").trim().slice(0, CLASS_ASK) };
    return plan.lessons.length || plan.ask ? plan : "broken";
  } catch { return "broken"; }
}
