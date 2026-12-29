/** The whole lines that are chosen, and what stands in them. */
export type Lines = { from: number; to: number; text: string };

/** The lines `from` to `to` replaced by others. An empty text takes them out. Nothing when other words stand there by now. */
export function withLines(all: string, { from, to, text }: Lines, next: string): string | null {
  const lines = all.split("\n");
  if (lines.slice(from - 1, to).join("\n") !== text) return null;
  lines.splice(from - 1, to - from + 1, ...(next === "" && lines.length > to - from + 1 ? [] : next.split("\n")));
  return lines.join("\n");
}

/** What questions outside of a job have cost on this day, in this browser. The server counts them for the limit by itself. */
const KEY = "floor-six-dev-aside", CHANGED = "floor-six-dev-aside";
const today = () => new Date().toDateString();
type Kept = { day: string; usd: number | null };
const read = (): Kept => { try { const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null; if (kept?.day === today()) return kept; } catch { /* private window, or not ours */ } return { day: today(), usd: 0 }; };
export const asideToday = () => read().usd;
export function addAside(usd: number | null) {
  const { usd: old } = read();
  try { localStorage.setItem(KEY, JSON.stringify({ day: today(), usd: old === null || usd === null ? null : old + usd } satisfies Kept)); } catch { /* private window */ }
  dispatchEvent(new Event(CHANGED));
}
export const hearAside = (hear: () => void) => { addEventListener(CHANGED, hear); return () => removeEventListener(CHANGED, hear); };
