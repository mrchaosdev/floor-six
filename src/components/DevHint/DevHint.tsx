import { useId, useRef } from "react";
import { CircleHelp } from "lucide-react";
import { zoomNow } from "@/dev/zoom";
import type { DevWords, HintId } from "@/content/dev";

/** Plain words for the terms that a part of the desk cannot do without. */
export function DevHint({ about, words }: { about: HintId; words: DevWords }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const { title, terms } = words.hints;
  // Next to the button, and never outside of the window.
  const place = () => {
    const from = button.current!.getBoundingClientRect(), own = box.current!;
    const { width, height } = own.getBoundingClientRect();
    const zoom = zoomNow();
    own.style.left = `${Math.max(8, Math.min(innerWidth - width - 8, from.left - 12)) / zoom}px`;
    own.style.top = `${(from.bottom + 4 + height > innerHeight ? Math.max(8, from.top - height - 4) : from.bottom + 4) / zoom}px`;
  };
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} title={title} aria-label={title} className="icon"><CircleHelp size={13} aria-hidden /></button>
      <div ref={box} id={id} popover="auto" role="note" onToggle={(event) => { if (event.newState === "open") place(); }} className="dev-hint fixed m-0 w-[min(21rem,calc(100vw-1rem))] border border-[var(--t3)] bg-[var(--t1)] p-3 text-[13px] leading-[1.45] font-normal whitespace-normal text-[var(--t4)] shadow-xl">
        <dl className="grid gap-2">{terms[about].map(([term, meaning]) => <div key={term} className="dev-hint-term"><dt className="font-semibold text-white">{term}</dt><dd>{meaning}</dd></div>)}</dl>
      </div>
    </>
  );
}
