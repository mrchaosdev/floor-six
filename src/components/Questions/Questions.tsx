import { Plus } from "lucide-react";
import type { Look } from "@/content/looks";

/** What people ask, folded up. */
export function Questions({ ui }: { ui: Look["ui"] }) {
  return (
    <section id="questions" className="questions scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-white px-5 py-10 sm:px-8 lg:py-12">
      <div className="questions-body grid gap-x-16 gap-y-4 lg:grid-cols-[1fr_1.6fr]">
        <h2 className="f6-big text-[clamp(2.3rem,3.2vw,3.2rem)]">{ui.askedTitle}</h2>
        <div className="questions-list">{ui.asked.map(([q, a]) => (
          <details key={q} className="group border-b-[3px] border-[var(--ink)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-2.5 text-lg font-semibold [&::-webkit-details-marker]:hidden">{q}<Plus className="shrink-0 transition-transform group-open:rotate-45" /></summary>
            <p className="max-w-[58ch] pb-4">{a}</p>
          </details>
        ))}</div>
      </div>
    </section>
  );
}
