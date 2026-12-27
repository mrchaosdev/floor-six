import { createContext, useContext, useSyncExternalStore } from "react";

const KEY = "floor-six:ticks";
/** What was ticked off, for each job by the moment it was given. */
type Ticks = Record<string, string[]>;
const LIMIT = 50;

/** It may be from an older version, or changed by hand. */
export function readTicks(text: string | null): Ticks {
  try {
    const it: unknown = JSON.parse(text ?? "{}");
    if (!it || typeof it !== "object" || Array.isArray(it)) return {};
    const good = (lines: unknown): lines is string[] => Array.isArray(lines) && lines.every((line) => typeof line === "string");
    const kept: Ticks = {};
    for (const [job, lines] of Object.entries(it as Record<string, unknown>)) if (/^\d+$/.test(job) && good(lines)) kept[job] = lines;
    return kept;
  } catch { return {}; }
}
/** The same with one line ticked, or not any more. The oldest jobs make room. */
export function withTick(ticks: Ticks, job: number, line: string): Ticks {
  const had = ticks[job] ?? [];
  const now = had.includes(line) ? had.filter((one) => one !== line) : [...had, line];
  const all: Ticks = { ...ticks, [job]: now };
  const rest = Object.entries(all).filter(([, lines]) => lines.length).sort((a, b) => Number(b[0]) - Number(a[0]));
  return Object.fromEntries(rest.slice(0, LIMIT));
}

let ticks: Ticks | null = null;
const watching = new Set<() => void>();
const load = () => { try { return readTicks(localStorage.getItem(KEY)); } catch { return {}; } };
const get = () => (ticks ??= load());
const tell = () => { for (const one of watching) one(); };
/** Another tab may tick the same list. */
const other = (event: StorageEvent) => { if (event.key === KEY) { ticks = null; tell(); } };
function watch(one: () => void) {
  if (!watching.size) window.addEventListener("storage", other);
  watching.add(one);
  return () => { watching.delete(one); if (!watching.size) window.removeEventListener("storage", other); };
}

const Job = createContext<number | null>(null);
/** The lines on the sheets in here can be ticked off. */
export const Ticking = Job.Provider;
/** Null where nothing can be ticked: on a draft, or while you write on the paper. */
export function useTicks(): { has: (line: string) => boolean; tick: (line: string) => void } | null {
  const job = useContext(Job);
  const all = useSyncExternalStore(watch, get, get);
  if (job === null) return null;
  return { has: (line) => (all[job] ?? []).includes(line), tick(line) {
    ticks = withTick(load(), job, line);
    // Where nothing can be kept it still works until the page is closed.
    try { localStorage.setItem(KEY, JSON.stringify(ticks)); } catch { /* private window */ }
    tell();
  } };
}

/** Tables that are lists of things to do or to get, by the name of their first column. */
export const isTodo = (columns: string[]) => /^(?:Khi nào|When|Lúc|Thứ cần mua|To buy|Mang theo|To pack)$/.test(columns[0]) || (/^(?:Bước|Step)$/.test(columns[0]) && /^(?:Xong khi|Done when)$/.test(columns[1] ?? ""));
