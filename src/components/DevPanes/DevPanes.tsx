import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { DevWords } from "@/content/dev";
import { PANES, mostOf, sizePane, usePanes, type PaneId } from "@/dev/panes";
import { zoomNow } from "@/dev/zoom";
import { cn } from "@/lib/cn";

const STEP = 16;

/** The edge of a panel. Pull it, or go to it with Tab and use the arrows. Twice pressed, or Enter, gives back the usual size. */
export function DevPanes({ id, words, className }: { id: PaneId; words: DevWords; className?: string }) {
  const { along, sign, least } = PANES[id];
  const grip = useRef<HTMLDivElement>(null);
  const from = useRef<{ at: number; size: number } | null>(null);
  const { sizes } = usePanes();
  const across = along === "x";
  const size = () => { const { width, height } = grip.current!.parentElement!.getBoundingClientRect(); return (across ? width : height) / zoomNow(); };
  const at = (event: PointerEvent) => (across ? event.clientX : event.clientY) / zoomNow();
  const key = (event: KeyboardEvent) => {
    const way = { [across ? "ArrowRight" : "ArrowDown"]: 1, [across ? "ArrowLeft" : "ArrowUp"]: -1 }[event.key];
    if (way) { event.preventDefault(); sizePane(id, size() + way * sign * STEP); }
    if (event.key === "Enter") { event.preventDefault(); sizePane(id, null); }
  };
  const [before, after] = [across ? "-right-[4px]" : "-bottom-[4px]", across ? "-left-[4px]" : "-top-[4px]"];
  return (
    <div
      ref={grip} role="separator" tabIndex={0} aria-orientation={across ? "vertical" : "horizontal"} aria-label={words.panes.grip(words.panes.names[id])} aria-valuemin={least} aria-valuemax={mostOf(id)} aria-valuenow={sizes[id] ?? least} aria-valuetext={sizes[id] ? `${sizes[id]} px` : words.panes.usual} title={words.panes.how}
      onKeyDown={key} onDoubleClick={() => sizePane(id, null)}
      onPointerDown={(event) => { if (event.button) return; event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.focus({ preventScroll: true }); from.current = { at: at(event), size: size() }; }}
      onPointerMove={(event) => { const start = from.current; if (start && Math.abs(at(event) - start.at) > 2) sizePane(id, start.size + (at(event) - start.at) * sign); }}
      onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
      className={cn("dev-panes absolute z-20 touch-none transition-colors hover:bg-[var(--sun)] focus-visible:bg-[var(--sun)] max-lg:hidden", across ? "inset-y-0 w-[7px] cursor-col-resize pointer-coarse:w-4" : "inset-x-0 h-[7px] cursor-row-resize pointer-coarse:h-4", sign > 0 ? before : after, className)}
    />
  );
}
