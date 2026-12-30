/** Without a hand on the mouse or the keyboard for this long, nobody is looking, and what only moves for fun can rest. */
const UP = 45_000;
let last = 0;
const ears = new Set<() => void>();
const move = () => { const back = isAway(); last = performance.now(); if (back) for (const ear of [...ears]) ear(); };

export const isAway = () => performance.now() - last > UP;
/** Calls `ear` when somebody comes back. */
export function onBack(ear: () => void) {
  if (!ears.size) { last = performance.now(); window.addEventListener("pointermove", move, { passive: true }); window.addEventListener("keydown", move); }
  ears.add(ear);
  return () => { ears.delete(ear); if (!ears.size) { window.removeEventListener("pointermove", move); window.removeEventListener("keydown", move); } };
}
