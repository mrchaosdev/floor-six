import { useSyncExternalStore } from "react";
import { CLASS_LESSONS, type ClassLesson } from "../content/class";

const KEY = "floor-six:learned";
/** The lessons that were done, in the order of the page. Only which ones: no answers, no times and no name. */
export function readLearned(value: unknown): ClassLesson[] {
  return Array.isArray(value) ? CLASS_LESSONS.filter((id) => value.includes(id)) : [];
}
const load = () => { try { return readLearned(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { return []; } };

let now: ClassLesson[] | null = null;
const watching = new Set<() => void>();
const get = () => (now ??= load());
const tell = () => { for (const one of watching) one(); };
/** The same page may be open twice. */
const other = (event: StorageEvent) => { if (event.key === KEY || event.key === null) { now = null; tell(); } };
function watch(one: () => void) {
  if (!watching.size) window.addEventListener("storage", other);
  watching.add(one);
  return () => { watching.delete(one); if (!watching.size) window.removeEventListener("storage", other); };
}
function put(next: ClassLesson[]) {
  now = next;
  // Where nothing can be kept it counts until the page is closed.
  try { if (next.length) localStorage.setItem(KEY, JSON.stringify(next)); else localStorage.removeItem(KEY); } catch { /* private window */ }
  tell();
}
export function learn(id: ClassLesson) { if (!get().includes(id)) put(readLearned([...get(), id])); }
export const forgetLearned = () => put([]);
export const useLearned = () => useSyncExternalStore(watch, get, get);
