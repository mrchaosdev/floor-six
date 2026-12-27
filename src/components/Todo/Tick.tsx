import type { ReactNode } from "react";

/** A box to tick, with its line. The whole line can be pressed. */
export function Tick({ on, onTick, children }: { on: boolean; onTick: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-9 cursor-pointer items-start gap-2.5 py-1 hover:bg-[#26283a]/5">
      <input type="checkbox" checked={on} onChange={onTick} className="mt-[.18em] size-[1.15em] shrink-0 cursor-pointer accent-[#26283a]" />
      <span className={on ? "line-through opacity-70" : undefined}>{children}</span>
    </label>
  );
}
