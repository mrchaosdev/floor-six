import { useSyncExternalStore, type CSSProperties } from "react";
import { zoomNow } from "./zoom";

/** What can be made larger: across or up and down, which way makes it larger, and how small and how large it may be, as a share of the window. */
export const PANES = {
  left: { along: "x", sign: 1, least: 180, most: 0.4, usual: "clamp(14.5rem,calc(16vw / var(--zoom)),22rem)" },
  right: { along: "x", sign: -1, least: 240, most: 0.45, usual: "clamp(18rem,calc(21vw / var(--zoom)),28rem)" },
  below: { along: "y", sign: -1, least: 110, most: 0.7, usual: "clamp(11.5rem,calc(29vh / var(--zoom)),24rem)" },
  team: { along: "y", sign: 1, least: 60, most: 0.6, usual: "55%" },
  git: { along: "y", sign: -1, least: 60, most: 0.6, usual: "34%" },
  terminal: { along: "x", sign: 1, least: 200, most: 0.6, usual: "minmax(0,1.1fr)" },
  log: { along: "x", sign: -1, least: 160, most: 0.4, usual: "minmax(0,0.9fr)" },
} as const;
export type PaneId = keyof typeof PANES;
export type SideId = "left" | "right" | "below";
type Kept = { sizes: Partial<Record<PaneId, number>>; hidden: SideId[] };

const KEPT = "floor-six-dev-panes";
function read(): Kept {
  try {
    const { sizes, hidden } = JSON.parse(localStorage.getItem(KEPT) ?? "") as Kept;
    return { sizes: Object.fromEntries(Object.entries(sizes).filter(([id, size]) => id in PANES && Number.isFinite(size))), hidden: hidden.filter((id) => ["left", "right", "below"].includes(id)) };
  } catch { return { sizes: {}, hidden: [] }; }
}
let now = read();
const listeners = new Set<() => void>();
function set(next: Kept) {
  now = next;
  try { localStorage.setItem(KEPT, JSON.stringify(now)); } catch { /* private window */ }
  for (const listener of [...listeners]) listener();
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const usePanes = () => useSyncExternalStore(subscribe, () => now);

export const mostOf = (id: PaneId) => Math.round((PANES[id].along === "x" ? innerWidth : innerHeight) / zoomNow() * PANES[id].most);
/** Nothing takes the usual size again. */
export function sizePane(id: PaneId, size: number | null) {
  const { [id]: _, ...rest } = now.sizes;
  set({ ...now, sizes: size === null ? rest : { ...rest, [id]: Math.round(Math.max(PANES[id].least, Math.min(mostOf(id), size))) } });
}
export const hideSide = (id: SideId, hidden = !now.hidden.includes(id)) => set({ ...now, hidden: hidden ? [...new Set([...now.hidden, id])] : now.hidden.filter((one) => one !== id) });
export const usualPanes = () => set({ sizes: {}, hidden: [] });

/** The sizes for the style sheet. One that was chosen on a larger screen still leaves room for the rest. */
export const paneStyle = ({ sizes, hidden }: Kept) => Object.fromEntries((Object.keys(PANES) as PaneId[]).map((id) => {
  const size = sizes[id];
  const { along, most, usual } = PANES[id];
  return [`--pane-${id}`, (hidden as string[]).includes(id) ? "0px" : size === undefined ? usual : `min(${size}px,calc(${most * 100}${along === "x" ? "vw" : "vh"} / var(--zoom)))`];
})) as CSSProperties;
