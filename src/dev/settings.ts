import { useSyncExternalStore } from "react";
import type { Trust } from "./wire";
import type { KeyId } from "./keys";

export type Settings = {
  /** Pixels. Nothing goes by the size of the screen. */
  text: number | null; code: number; tone: "night" | "black"; trust: Trust; budget: number; sound: boolean;
  /** Tell it outside of the page too. */
  notify: boolean; keys: Partial<Record<KeyId, string>>;
};
export const USUAL: Settings = { text: null, code: 13, tone: "night", trust: "askSome", budget: 0.5, sound: false, notify: false, keys: {} };

const KEPT = "floor-six-dev-settings";
/** Only what makes sense is taken over from last time. */
function read(): Settings {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "{}") as Partial<Settings>;
    const good = Object.fromEntries(Object.entries(USUAL).map(([name, usual]) => { const value = kept[name as keyof Settings]; return [name, name === "text" ? (typeof value === "number" ? value : null) : typeof value === typeof usual ? value : usual]; }));
    return good as Settings;
  } catch { return USUAL; }
}
let now = read();
const listeners = new Set<() => void>();
export const settings = () => now;
export function setSettings(change: Partial<Settings>) {
  now = { ...now, ...change };
  try { localStorage.setItem(KEPT, JSON.stringify(now)); } catch { /* private window */ }
  for (const listener of [...listeners]) listener();
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useSettings = () => useSyncExternalStore(subscribe, settings);
