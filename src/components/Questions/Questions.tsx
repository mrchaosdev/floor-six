import { Plus } from "lucide-react";
import type { Look } from "@/content/looks";

/** What people ask, folded up. */
export function Questions({ ui }: { ui: Look["ui"] }) {
  return (
    <section id="questions" className="questions scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-white px-5 py-16 sm:px-8 lg:py-24">
      <div className="questions-body grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
        <h2 className="f6-big text-[clamp(2.8rem,5.4vw,5.4rem)]">{ui.askedTitle}</h2>
        <div className="questions-list">{ui.asked.map(([q, a]) => (
          <details key={q} className="group border-b-[3px] border-[var(--ink)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-xl font-semibold [&::-webkit-details-marker]:hidden">{q}<Plus className="shrink-0 transition-transform group-open:rotate-45" /></summary>
            <p className="max-w-[58ch] pb-5">{a}</p>
          </details>
        ))}</div>
      </div>
    </section>
  );
}
