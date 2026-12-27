import { sum, total } from "@/team/cost";
import type { View } from "@/team/director";
import { lesson } from "@/content/lesson";

/** Real money only, over all jobs, dropped ones too. */
export function Session({ view }: { view: View }) {
  const real = view.spends.filter((spend) => spend.real);
  return real.length ? <span className="mt-2 block">{lesson(view.look.lang).cost.session}: <b className="font-semibold text-white tabular-nums">{total(sum(real), true, view.look.lang)}</b></span> : null;
}
