import { workspace } from "@/content/workspace";
import type { Look } from "@/content/looks";

/** How it goes, under the room, for whoever is here for the first time. */
export function Steps({ look }: { look: Look }) {
  const { steps, how } = workspace(look);
  return (
    <ol className="grid flex-1 content-evenly gap-3 border-t-2 border-[var(--t2)] px-5 py-3.5 text-[var(--t4)] max-lg:hidden">
      {steps.map((step, i) => (
        <li key={step} className="grid grid-cols-[2.2rem_minmax(0,1fr)] items-start gap-x-3">
          <span aria-hidden className="f6-big text-[2.6rem] text-[var(--hot2)]">{i + 1}</span>
          <span className="leading-snug"><b className="block text-lg font-semibold text-white">{step}</b>{how[i]}</span>
        </li>
      ))}
    </ol>
  );
}
