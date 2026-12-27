import { Pencil, Play } from "lucide-react";
import { lesson } from "@/content/lesson";
import type { View } from "@/team/director";
import type { OwnPlan } from "@/team/own";
import { PlanCard } from "./PlanCard";

/** What opens when someone follows a link with a plan in it. Nothing runs before they say so. */
export function SharedPlan({ view, plan, onWatch, onEdit, onClose }: { view: View; plan: OwnPlan | "broken"; onWatch: (plan: OwnPlan) => void; onEdit: (plan: OwnPlan) => void; onClose: () => void }) {
  const { own } = lesson(view.look.lang);
  const words = own.share;
  if (plan === "broken") return <PlanCard view={view} plan={null} title={words.title} onClose={onClose} />;
  return (
    <PlanCard view={view} plan={plan} title={words.title} onClose={onClose}>
      <button type="button" autoFocus onClick={() => onWatch(plan)} className="f6-key flex items-center gap-2 px-3 py-2.5 text-lg whitespace-nowrap sm:px-6 sm:text-xl"><Play size={20} />{words.watch}</button>
      <button type="button" onClick={() => onEdit(plan)} className="f6-key plain flex items-center gap-2 px-3 py-2.5 whitespace-nowrap sm:px-4"><Pencil size={18} />{words.edit}</button>
      {view.live ? <p className="basis-full text-base font-semibold">{own.live}</p> : null}
    </PlanCard>
  );
}
