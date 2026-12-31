import { useSyncExternalStore } from "react";
import { KEYS, freeKey, type KeyId } from "./keys.ts";
import { cleanClothes, type Wardrobe } from "./clothes.ts";
import type { Trust } from "./wire";
import type { Recipe } from "@/content/dev-recipes";

/** What is worth a notification. */
export const NEWS = ["approval", "ask", "ready", "failed"] as const;
export type News = (typeof NEWS)[number];
/** Enough to have one for everything, and few enough to find it. */
export const MOST_RECIPES = 20;
const LONGEST_RECIPE = 4000;
/** Every choice there is, so that nothing else gets in from an old visit or from a file. */
export const CHOICES = {
  tone: ["night", "black"], trust: ["askAll", "askSome", "inFolder"], wrap: ["auto", "on", "off"], tab: ["auto", "2", "4", "8", "tab"], saves: ["hand", "soon"], history: [1000, 10_000, 50_000],
  /** Seconds. With 0 he only does it when you press. */
  whip: [0, 5, 15, 60],
} as const;
export type Settings = {
  /** Pixels. Nothing goes by the size of the screen. */
  text: number | null; code: number; tone: "night" | "black"; trust: Trust;
  /** Dollars for one job. Nothing is no limit. */
  budget: number | null;
  sound: boolean;
  /** Tell it outside of the page too, and what. */
  notify: boolean; news: News[]; keys: Partial<Record<KeyId, string>>;
  /** The farm, the whip and all other play. Without it the team is a plain list. */
  fun: boolean;
  /** Two people on the box you write in, how often the whip cracks by itself, and nothing that moves at all. */
  people: boolean; /** Words for somebody who hands out a first job. */ guide: boolean; whip: (typeof CHOICES.whip)[number]; calm: boolean;
  wrap: "auto" | "on" | "off"; tab: (typeof CHOICES.tab)[number]; lines: boolean; saves: "hand" | "soon";
  /** The terminal that opens. Nothing leaves it to the server. */
  shell: string | null; history: (typeof CHOICES.history)[number]; blink: boolean;
  /** Jobs of your own that you hand out again and again. */
  recipes: Recipe[];
  /** Look once a day whether there is a newer 3AM. Off until the person wants it, because it asks somebody on the network. */
  updates: boolean;
  /** What everybody wears. */
  clothes: Wardrobe;
};
export const USUAL: Settings = {
  text: null, code: 13, tone: "night", trust: "askSome", budget: 0.5, sound: false, notify: false, news: [...NEWS], keys: {},
  fun: true, people: true, guide: true, whip: 5, calm: false, wrap: "auto", tab: "auto", lines: true, saves: "hand", shell: null, history: 10_000, blink: true, recipes: [], updates: false, clothes: {},
};
export const SIZES = { text: [12, 17], code: [11, 20] } as const;

/** Only what makes sense is taken over. Everything else is as usual. */
export function clean(given: unknown): Settings {
  const kept = (given && typeof given === "object" ? given : {}) as Partial<Record<keyof Settings, unknown>>;
  const good: Record<string, unknown> = { ...USUAL };
  for (const [name, all] of Object.entries(CHOICES)) if ((all as readonly unknown[]).includes(kept[name as keyof Settings])) good[name] = kept[name as keyof Settings];
  for (const name of ["sound", "notify", "fun", "people", "calm", "guide", "lines", "blink", "updates"] as const) if (typeof kept[name] === "boolean") good[name] = kept[name];
  for (const name of ["text", "code"] as const) { const size = kept[name], [least, most] = SIZES[name]; if (typeof size === "number" && size >= least && size <= most) good[name] = size; }
  good.clothes = cleanClothes(kept.clothes);
  if (kept.budget === null || (typeof kept.budget === "number" && Number.isFinite(kept.budget) && kept.budget > 0)) good.budget = kept.budget;
  if (typeof kept.shell === "string" && kept.shell.length < 40) good.shell = kept.shell;
  if (Array.isArray(kept.news)) good.news = NEWS.filter((one) => (kept.news as unknown[]).includes(one));
  if (Array.isArray(kept.recipes)) good.recipes = (kept.recipes as Partial<Recipe | null>[]).flatMap((one) => (typeof one?.name === "string" && typeof one.text === "string" && one.name.trim() && one.text.trim() && one.text.length <= LONGEST_RECIPE ? [{ name: one.name.slice(0, 40), text: one.text }] : [])).slice(0, MOST_RECIPES);
  if (kept.keys && typeof kept.keys === "object") good.keys = Object.fromEntries(Object.entries(kept.keys).filter(([id, name]) => id in KEYS && typeof name === "string" && freeKey(name)));
  return good as Settings;
}

const KEPT = "floor-six-dev-settings";
function read(): Settings { try { return clean(JSON.parse(localStorage.getItem(KEPT) ?? "{}")); } catch { return USUAL; } }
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

/** What stands in a file with settings. Sizes of panels stay out: they belong to a screen, not to a person. */
const FILE = "3am-settings";
export const fileOf = (all: Settings) => JSON.stringify({ [FILE]: 1, ...all }, null, 2);
/** Nothing when it is some other file. */
export function fromFile(text: string): Settings | null {
  try { const given = JSON.parse(text) as Record<string, unknown> | null; return given && FILE in given ? clean(given) : null; } catch { return null; }
}
