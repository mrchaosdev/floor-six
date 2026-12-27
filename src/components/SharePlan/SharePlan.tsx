import { useEffect, useState } from "react";
import { Check, Eye, Share2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { lesson } from "@/content/lesson";
import type { View } from "@/team/director";
import type { OwnPlan } from "@/team/own";
import { toLink } from "@/team/share";
import { PlanCard } from "../PlanCard";

/** One press: the link is copied, or on a phone the share sheet opens. */
export function SharePlan({ view, plan, disabled, className }: { view: View; plan: OwnPlan; disabled?: boolean; className?: string }) {
  const words = lesson(view.look.lang).own.share;
  const [state, setState] = useState<"" | "copied" | "sent" | "failed">("");
  const [peek, setPeek] = useState(false);
  const link = disabled ? "" : toLink(plan);
  // Another plan is another link.
  useEffect(() => setState(""), [link]);

  const share = async () => {
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: plan.ask, url: link }); return setState("sent"); }
      catch (error) { if ((error as Error).name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(link); setState("copied"); } catch { setState("failed"); }
  };

  return (
    <div className="share-plan grid gap-2">
      <button type="button" disabled={disabled} onClick={() => void share()} className={cn("flex items-center justify-center gap-2 px-4 py-2 font-semibold disabled:opacity-50", className)}>
        {state === "copied" ? <Check size={18} /> : <Share2 size={18} />}{state === "copied" ? words.copied : words.share}
      </button>
      <p role="status" className={cn("text-base", !state && "sr-only")}>{state === "copied" ? words.paste : state === "failed" ? words.byHand : ""}</p>
      {state === "failed" ? <input readOnly aria-label={words.byHand} value={link} onFocus={(event) => event.target.select()} className="w-full border-2 border-[var(--t4)] bg-transparent px-2.5 py-1.5" /> : null}
      {state ? <button type="button" onClick={() => setPeek(true)} className="flex items-center gap-2 justify-self-start underline decoration-2 underline-offset-4 hover:no-underline"><Eye size={17} />{words.peek}</button> : null}
      {peek ? <PlanCard view={view} plan={plan} title={words.peekTitle} onClose={() => setPeek(false)} /> : null}
    </div>
  );
}
