import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, Check } from "lucide-react";
import { takeaway } from "@/content/takeaway";
import type { Path } from "@/team/fill";
import type { Finished } from "@/team/past";
import { Origin, Sheet } from "../Sheet";
import { Editable } from "../Sheet/Text";

const OPEN = '[data-gap="open"]';

/** The result as paper you can write on. Enter goes to the next gap. */
export function Fill({ job, onWrite, onDone }: { job: Finished; onWrite: (path: Path, text: string, para?: number) => void; onDone: () => void }) {
  const words = takeaway(job.lang);
  const paper = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(0);
  // What is on the paper stays as it was opened: the browser holds what you write.
  const [first] = useState(job);
  const count = useCallback(() => setLeft(paper.current?.querySelectorAll(OPEN).length ?? 0), []);
  const next = useCallback(() => {
    const here = document.activeElement;
    const gaps = [...(paper.current?.querySelectorAll<HTMLElement>(OPEN) ?? [])];
    const to = gaps.find((gap) => here && here !== gap && here.compareDocumentPosition(gap) & Node.DOCUMENT_POSITION_FOLLOWING) ?? gaps[0];
    to?.focus({ preventScroll: true });
    to?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);
  const last = useRef<Element | null>(null);
  useEffect(() => {
    count();
    // With a keyboard at hand you can type straight away. On a phone that would push the page up before you have seen it.
    if (matchMedia("(hover: hover)").matches) paper.current?.querySelector<HTMLElement>(OPEN)?.focus({ preventScroll: true });
  }, [count]);
  return (
    <div className="fill" data-fill>
      <div className="fill-bar sticky -top-5 z-10 -mx-5 -mt-5 flex flex-wrap items-center gap-2 border-b-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-2">
        <p role="status" className="mr-auto flex min-h-11 items-center gap-2 font-semibold">{left ? words.left(left) : <><Check aria-hidden strokeWidth={3} size={19} />{words.full}</>}</p>
        {/* A press takes the cursor away from the paper, so where it was is remembered first. */}
        {left ? <button type="button" onPointerDown={() => { last.current = document.activeElement; }} onClick={() => { if (last.current instanceof HTMLElement && paper.current?.contains(last.current)) last.current.focus({ preventScroll: true }); next(); }} className="f6-key plain mb-1 flex min-h-11 items-center gap-2 px-4"><ArrowDown size={18} aria-hidden />{words.next}</button> : null}
        <button type="button" onClick={onDone} className="f6-key mb-1 min-h-11 px-5">{words.filled}</button>
      </div>
      <p className="mt-3 leading-snug">{words.fillWhy}</p>
      <div ref={paper} lang={job.lang} className="fill-paper f6-paper mt-3 border-2 border-[var(--ink)]" onInput={count} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); next(); } }}>
        <Origin lang={job.lang} real={job.real} edited={job.edited} />
        <Editable value={{ base: ["final"], set: onWrite, label: words.gap }}><Sheet output={first.final} parts={first.parts} review={words.check} /></Editable>
      </div>
    </div>
  );
}
