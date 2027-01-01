import { readPlan, type NamedPlan } from "../components/PlanYourOwn/saved";
import { readTicks } from "../components/Todo/ticks";
import { PAST_LIMIT, isFinished, type Finished } from "./past";
import { readLearned } from "./progress";
import { readOutput, readText } from "./shareResult";
import { readNames, readOwns } from "./staff";
import { TEAM_LIMIT, readTeam, type Team } from "./teams";

/** Everything this browser keeps for the office, in one file. No keys: those are never kept. */
const MARK = "floor-six-backup";
const PLAN_LIMIT = 20;
/** Fifty jobs are a few hundred kilobytes. More than this is another kind of file. */
export const BACKUP_LIMIT = 20_000_000;
const KEYS = { jobs: "floor-six:done", teams: "floor-six:teams", plans: "floor-six:plans", plan: "floor-six:plan", names: "floor-six:names", ticks: "floor-six:ticks", learned: "floor-six:learned", own: "floor-six:own" } as const;
type What = keyof typeof KEYS;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const get = (store: Store, what: What): unknown => { try { return JSON.parse(store.getItem(KEYS[what]) ?? "null"); } catch { return null; } };
const all = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A job out of a file is read field by field, like one out of a link: a stranger may have written it. */
function readJob(value: unknown): Finished | null {
  if (!isFinished(value)) return null;
  const parts = (list: Finished["parts"]) => list.slice(0, 20).map(({ file, output }) => ({ file: readText(file, 100), output: readOutput(output) }));
  try {
    const { ask, lang, real, at, final, prompt, steps, edited, before } = value;
    return {
      ask: readText(ask), lang, real, at, final: readOutput(final), parts: parts(value.parts), prompt: readText(prompt, 400_000),
      steps: steps.slice(0, 20).map(({ title, file, text }) => ({ title: readText(title, 300), file: readText(file, 100), text: readText(text, 200_000) })),
      ...(edited === true ? { edited } : {}), ...(before ? { before: { ask: readText(before.ask), final: readOutput(before.final), parts: parts(before.parts) } } : {}),
    };
  } catch { return null; }
}
const readNamed = (value: unknown): NamedPlan | null => {
  const { name, plan } = (value ?? {}) as Record<string, unknown>;
  const read = readPlan(plan);
  return typeof name === "string" && name.trim() && read ? { name: readText(name, 60).trim(), plan: read } : null;
};

export type Kept = { jobs: number; teams: number; people: number; plans: number; learned: number };
export function keptNow(store: Store = localStorage): Kept {
  return { jobs: all(get(store, "jobs")).length, teams: all(get(store, "teams")).length, people: readOwns(get(store, "own")).length, plans: all(get(store, "plans")).length, learned: readLearned(get(store, "learned")).length };
}
export function toBackup(store: Store = localStorage, at = new Date()): string {
  const data = Object.fromEntries((Object.keys(KEYS) as What[]).flatMap((what) => { const value = get(store, what); return value === null ? [] : [[what, value]]; }));
  return JSON.stringify({ kind: MARK, version: 1, at: at.toISOString(), data });
}

/** `left` is what had no room or could not be read. */
export type Added = Kept & { left: number };
export type Trouble = "broken" | "newer" | "full";

/**
 * Adds what is in the file to what is here. What you have stays as it is: the same job, team or plan is not written over.
 * Everything is read before anything is written, and when the browser has no room all of it goes back.
 */
export function takeBackup(text: string, store: Store = localStorage): Added | Trouble {
  let data: Record<string, unknown>;
  try {
    const file = JSON.parse(text) as { kind?: unknown; version?: unknown; data?: unknown } | null;
    if (file?.kind !== MARK || !file.data || typeof file.data !== "object" || Array.isArray(file.data)) return "broken";
    if (file.version !== 1) return typeof file.version === "number" && file.version > 1 ? "newer" : "broken";
    data = file.data as Record<string, unknown>;
  } catch { return "broken"; }

  let left = 0;
  const write: [What, unknown][] = [];
  const added: Kept = { jobs: 0, teams: 0, people: 0, plans: 0, learned: 0 };
  /** Yours first, then what is new as long as there is room. */
  const add = <T>(what: "jobs" | "teams" | "plans", read: (one: unknown) => T | null, id: (one: T) => unknown, most: number, sort?: (a: T, b: T) => number) => {
    const mine = all(get(store, what)), had = new Set(mine.flatMap((one) => { const ok = read(one); return ok ? [id(ok)] : []; })), fresh: T[] = [];
    for (const one of all(data[what])) {
      const ok = read(one);
      if (!ok) left++;
      else if (!had.has(id(ok))) { had.add(id(ok)); fresh.push(ok); }
    }
    if (sort) fresh.sort(sort);
    const room = Math.max(0, most - mine.length);
    left += Math.max(0, fresh.length - room);
    added[what] = Math.min(fresh.length, room);
    if (!added[what]) return;
    const both = [...mine, ...fresh.slice(0, room)];
    write.push([what, sort ? (both as T[]).sort(sort) : both]);
  };
  add<Finished>("jobs", readJob, ({ at }) => at, PAST_LIMIT, (a, b) => b.at - a.at);
  add<Team>("teams", readTeam, ({ name }) => name, TEAM_LIMIT);
  add<NamedPlan>("plans", readNamed, ({ name }) => name, PLAN_LIMIT);

  const learned = readLearned(get(store, "learned")), more = readLearned([...learned, ...readLearned(data.learned)]);
  if (more.length > learned.length) { added.learned = more.length - learned.length; write.push(["learned", more]); }
  const ticks = readTicks(JSON.stringify(data.ticks ?? {})), mine = readTicks(store.getItem(KEYS.ticks));
  if (Object.keys(ticks).some((job) => !Object.hasOwn(mine, job))) write.push(["ticks", { ...ticks, ...mine }]);
  // These there is only one of each, so they only fill an empty place.
  // The desk somebody sits at belongs to their parts, so nobody is moved to another one.
  const own = readOwns(get(store, "own")), came = readOwns(data.own).filter(({ id, name }) => !own.some((one) => one.id === id || one.name.toLowerCase() === name.toLowerCase()));
  if (came.length) { added.people = came.length; write.push(["own", [...own, ...came]]); }
  const names = data.names === undefined ? null : readNames(data.names), plan = data.plan === undefined ? null : readPlan(data.plan);
  if (names && get(store, "names") === null) write.push(["names", names]);
  if (plan && get(store, "plan") === null) write.push(["plan", plan]);

  const before = write.map(([what]) => [KEYS[what], store.getItem(KEYS[what])] as const);
  try { for (const [what, value] of write) store.setItem(KEYS[what], JSON.stringify(value)); } catch {
    // What was written first makes room again for what was there.
    for (const [key] of before) store.removeItem(key);
    for (const [key, old] of before) if (old !== null) store.setItem(key, old);
    return "full";
  }
  return { ...added, left };
}
