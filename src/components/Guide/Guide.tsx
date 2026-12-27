import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import type { View } from "@/team/director";
import { workspace } from "@/content/workspace";

/** Where you are, in three steps anyone knows. Buttons go at the end. */
export function Guide({ view, sentence, children }: { view: View; sentence?: string; children?: ReactNode }) {
  const words = workspace(view.look);
  const { phase } = view;
  const at = phase === "planning" ? 0 : phase === "asking" ? 1 : 2;
  return (
    <div className="guide flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-[var(--cool)] px-2 py-1 lg:px-3 text-[var(--t0)] md:flex-nowrap">
      <ol className="flex w-full flex-wrap justify-between gap-x-0.5 max-lg:text-[16px] max-[24rem]:text-[14px] md:w-auto md:justify-start lg:gap-x-1">
        {words.steps.map((name, i) => {
          const over = i < at || phase === "done";
          return (
            <li key={name} aria-current={i === at ? "step" : undefined} className={cn("flex min-h-10 items-center justify-center gap-1 px-1 leading-tight font-semibold whitespace-nowrap lg:gap-1.5 lg:px-3", i === at && "bg-[var(--t0)] text-[var(--soft)]")}>
              {over ? <Check aria-hidden size={16} strokeWidth={3} className="shrink-0" /> : <span aria-hidden>{i + 1}</span>}{name}
            </li>
          );
        })}
      </ol>
      {sentence ? <p aria-live="polite" title={sentence} className="line-clamp-2 min-w-0 flex-1 text-[17px] leading-tight">{sentence}</p> : null}
      <div className="guide-buttons ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">{children}</div>
    </div>
  );
}
