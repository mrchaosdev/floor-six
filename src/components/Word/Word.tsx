import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** One hard word. Point at it, tab to it or touch it, and it says what it means. */
export function Word({ children, name, meaning }: { children: string; name: string; meaning: string }) {
  const [open, setOpen] = useState(false);
  const word = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  /** It was open already when the finger came down, so this press closes it. */
  const again = useRef(false);
  const id = useId();
  /** Next to its word, also while the page scrolls. False when the word is out of sight. */
  const place = () => {
    const [from, box] = [word.current, tip.current];
    if (!from || !box) return true;
    const at = from.getBoundingClientRect();
    const wide = document.documentElement.clientWidth;
    box.style.left = `${Math.max(8, Math.min(wide - box.offsetWidth - 8, (at.left + at.right - box.offsetWidth) / 2))}px`;
    box.style.top = `${at.top - box.offsetHeight - 8 < 8 ? at.bottom + 8 : at.top - box.offsetHeight - 8}px`;
    return at.bottom > 0 && at.top < window.innerHeight;
  };
  useLayoutEffect(() => { if (open) place(); }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    // Tabbing to a word that is out of sight scrolls to it first, so only a word that has left closes.
    let been = false;
    const move = () => { if (place()) been = true; else if (been) close(); };
    const press = (event: PointerEvent) => { if (!word.current?.contains(event.target as Node) && !tip.current?.contains(event.target as Node)) close(); };
    // It takes Escape for itself, so a card or the full screen under it stays.
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } };
    window.addEventListener("scroll", move, { capture: true, passive: true });
    window.addEventListener("pointerdown", press);
    window.addEventListener("keydown", key, { capture: true });
    return () => { window.removeEventListener("scroll", move, { capture: true }); window.removeEventListener("pointerdown", press); window.removeEventListener("keydown", key, { capture: true }); };
  }, [open]);
  return (
    <>
      <button ref={word} type="button" aria-describedby={open ? id : undefined} className="inline min-h-0! cursor-help p-0 font-[inherit] underline decoration-dotted decoration-2 underline-offset-4 hover:decoration-solid"
        onPointerEnter={(event) => { if (event.pointerType === "mouse") setOpen(true); }} onPointerLeave={(event) => { if (event.pointerType === "mouse" && document.activeElement !== word.current) setOpen(false); }}
        onPointerDown={(event) => { again.current = open && event.pointerType !== "mouse"; }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onClick={() => { setOpen(!again.current); again.current = false; }}>{children}</button>
      {open ? createPortal(
        <span ref={tip} id={id} role="tooltip" className="fixed z-[70] block w-max max-w-[min(22rem,calc(100vw-1rem))] border-[3px] border-[var(--ink)] bg-white px-3 py-2 text-left font-['Bai_Jamjuree'] text-[17px] leading-snug font-normal text-[var(--ink)] shadow-[0_5px_0_var(--ink)]"><b className="font-semibold">{name}.</b> {meaning}</span>,
        // Inside an open card, because that lies above everything else.
        word.current?.closest("dialog") ?? word.current?.closest(".page") ?? document.body,
      ) : null}
    </>
  );
}
