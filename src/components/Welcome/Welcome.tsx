import { useEffect, useRef, useState } from "react";
import { welcomeWords } from "@/content/welcome";
import type { View } from "@/team/director";
import { cn } from "@/lib/cn";
import { placeFor, type Box, type Place } from "./place";
import { seen } from "./seen";

/** What each of the five sentences points at. The first one that is on the screen counts. */
const TARGETS = [[".ask-question form"], [".approve-slim .f6-key", ".approve .f6-key"], [".workspace-chat-field form", ".bar form", ".bar"], [".papers li"], [".papers-ready .f6-key"]];
const ARROW = { below: "-top-[11px] rotate-45 border-t-[3px] border-l-[3px]", above: "-bottom-[11px] rotate-45 border-r-[3px] border-b-[3px]", right: "-left-[11px] rotate-45 border-b-[3px] border-l-[3px]", left: "-right-[11px] rotate-45 border-t-[3px] border-r-[3px]" };

/** One sentence at a time next to the thing it is about, from the first job to the first result. It never comes back. */
export function Welcome({ view, onDone }: { view: View; onDone: () => void }) {
  const { phase } = view;
  const words = welcomeWords(view.look.lang);
  const [read, setRead] = useState(0);
  const step = phase === "idle" ? 0 : phase === "asking" || phase === "planning" ? 1 : phase === "done" ? (read > 3 ? 4 : 3) : 2;
  const [hidden, setHidden] = useState(-1);
  const [at, setAt] = useState<{ target: Box; place: Place } | null>(null);
  const card = useRef<HTMLElement>(null);
  const leave = () => { seen(); onDone(); };
  // Whoever has had a result knows the way.
  const been = useRef(false);
  useEffect(() => { if (phase === "done") been.current = true; else if (been.current && phase === "idle") leave(); }, [phase]);

  useEffect(() => {
    let frame = 0;
    let last = "";
    let before = "";
    let count = 0;
    const look = () => {
      frame = requestAnimationFrame(look);
      const here = TARGETS[step].flatMap((query) => [...document.querySelectorAll<HTMLElement>(query)]).find((it) => it.offsetParent !== null);
      const size = card.current;
      // Looking for a place takes time, so only when something moved, and now and then.
      const box = here?.getBoundingClientRect();
      const now = [box?.left, box?.top, box?.width, box?.height, size?.offsetHeight, window.innerWidth, window.innerHeight].join();
      if (now === before && ++count % 20) return;
      before = now;
      let next: { target: Box; place: Place } | null = null;
      // A card on top of everything has the screen to itself.
      if (here && size && !document.querySelector("dialog[open]")) {
        const target = here.getBoundingClientRect();
        const top = document.querySelector(".header")?.getBoundingClientRect().bottom ?? 0;
        const screen = { width: document.documentElement.clientWidth, height: window.innerHeight, top: Math.max(0, top) };
        const seenBy = { left: Math.max(0, target.left), top: Math.max(screen.top, target.top), right: Math.min(screen.width, target.right), bottom: Math.min(screen.height, target.bottom) };
        // A paper is taller than there is room beside it, so its first lines will do.
        if (step === 3) seenBy.bottom = Math.min(seenBy.bottom, seenBy.top + 96);
        if (seenBy.bottom - seenBy.top > 20) {
          const others = [...document.querySelectorAll<HTMLElement>("button, input, textarea, a[href]")].filter((it) => !here.contains(it) && !size.contains(it) && it.offsetParent !== null).map((it) => it.getBoundingClientRect());
          const place = placeFor(seenBy, { width: size.offsetWidth, height: size.offsetHeight }, screen, others);
          if (place) next = { target: seenBy, place };
        }
      }
      const told = JSON.stringify(next);
      if (told !== last) { last = told; setAt(next); }
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [step]);
  // Escape first closes what lies on top.
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector("dialog[open]") && !document.fullscreenElement) leave(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // The keyboard lands on the heading of what is new. From there Tab goes to the card first, and from the card back to where it was.
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const on = document.activeElement;
      const buttons = [...(card.current?.querySelectorAll<HTMLElement>("button") ?? [])];
      if (event.key !== "Tab" || !at || !buttons.length || !(on instanceof HTMLElement)) return;
      if (!event.shiftKey && on.tabIndex === -1 && on !== document.body && !card.current?.contains(on)) { event.preventDefault(); from.current = on; buttons[0].focus({ preventScroll: true }); }
      else if (from.current?.isConnected && (event.shiftKey ? on === buttons[0] : on === buttons.at(-1))) {
        const next = [...document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex='0']")].find((it) => !card.current?.contains(it) && it.offsetParent !== null && !(it as HTMLButtonElement).disabled && from.current!.compareDocumentPosition(it) & Node.DOCUMENT_POSITION_FOLLOWING);
        event.preventDefault();
        (event.shiftKey ? from.current : next)?.focus();
        from.current = null;
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [at]);
  if (phase === "planning" || hidden === step) return null;
  const last = step === 4;
  const { target, place } = at ?? {};
  const tip = target && place ? (place.side === "below" || place.side === "above" ? { left: Math.max(14, Math.min(300, (target.left + target.right) / 2 - place.left - 9)) } : { top: Math.max(14, Math.min(90, (target.top + target.bottom) / 2 - place.top - 9)) }) : undefined;
  return (
    <>
      {target ? <span aria-hidden className="pointer-events-none fixed z-[55] border-[4px] border-[var(--hot)] outline-2 outline-white" style={{ left: target.left - 5, top: target.top - 5, width: target.right - target.left + 10, height: target.bottom - target.top + 10 }} /> : null}
      <aside ref={card} aria-label={words.name} className={cn("welcome", "fixed z-[56] w-[21rem] max-w-[calc(100vw-1rem)] border-[3px] border-[var(--ink)] bg-white px-3.5 pt-3 pb-2.5 text-[17px] leading-snug text-[var(--ink)] shadow-[0_6px_0_var(--ink)]", !place && "invisible")} style={{ left: place?.left ?? 0, top: place?.top ?? 0 }}>
        {place ? <i aria-hidden className={cn("absolute size-[18px] border-[var(--ink)] bg-white", ARROW[place.side])} style={tip} /> : null}
        <p role="status" className="font-semibold">{words.steps[step]}</p>
        <div className="welcome-buttons mt-1 flex items-center gap-3 text-base">
          <span className="tabular-nums">{step + 1}/5</span>
          {last ? null : <button type="button" onClick={leave} className="min-h-11 underline decoration-2 underline-offset-4 hover:no-underline">{words.skip}</button>}
          <button type="button" onClick={() => { if (last) leave(); else if (step === 3) setRead(4); else setHidden(step); }} className="ml-auto min-h-11 border-2 border-[var(--ink)] bg-[var(--cool)] px-4 font-semibold hover:bg-[var(--ink)] hover:text-white">{step === 3 ? words.next : words.done}</button>
        </div>
      </aside>
    </>
  );
}
