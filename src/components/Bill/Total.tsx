import { sum, total } from "@/team/cost";
import type { View } from "@/team/director";
import { jobOf } from "./jobOf";

/** What this job has used so far, small enough for a tab. */
export function Total({ view }: { view: View }) {
  const spends = jobOf(view);
  return spends.length ? <span className="font-normal tabular-nums">{total(sum(spends), spends.some(({ real }) => real), view.look.lang)}</span> : null;
}
