/** The six who are always here. */
export type Six = "lead" | "gather" | "analyse" | "make1" | "make2" | "review";
/** There are two more desks, for people you add yourself. */
export const OWN = ["own1", "own2"] as const;
export type OwnId = (typeof OWN)[number];
export type Role = Six | OwnId;
export const isOwn = (id: unknown): id is OwnId => OWN.includes(id as OwnId);
/** What a part of a job asks for. The two makers share one kind. */
export type Kind = "gather" | "analyse" | "make";

/** Who makes the model. Everyone on the floor can work with another one. */
export const MAKERS = ["claude", "gpt", "gemini", "deepseek", "glm", "other"] as const;
export type Maker = (typeof MAKERS)[number];
export const MAKER: Record<Maker, { name: string; key: string; by?: string }> = { claude: { name: "Claude", key: "sk-ant-..." }, gpt: { name: "GPT", key: "sk-..." }, gemini: { name: "Gemini", key: "AIza..." }, deepseek: { name: "DeepSeek", key: "sk-..." }, glm: { name: "GLM", key: "", by: "Z.ai" }, other: { name: "Other", key: "" } };
/** “Other” is a word rather than a name, so it is translated. */
export const makerName = (maker: Maker, lang: "en" | "vi") => (maker === "other" && lang === "vi" ? "Hãng khác" : MAKER[maker].name);
/** One model on the floor: a maker and a size. */
export type Model = { maker: Maker; tier: Tier };

/** Three sizes, cheapest first. They go by the names Claude gave them, whoever makes the model. */
export const TIERS = ["haiku", "sonnet", "opus"] as const;
export type Tier = (typeof TIERS)[number];
export const cheaper = (a: Tier, b: Tier) => (TIERS.indexOf(a) < TIERS.indexOf(b) ? a : b);
export const below = (tier: Tier) => TIERS[Math.max(0, TIERS.indexOf(tier) - 1)];
export const above = (tier: Tier) => TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(tier) + 1)];

export type Person = {
  id: Role; kind: Kind | "lead" | "review"; name: string; job: string; body: string; never: string;
  /** First of three rows on the sheet: standing, left foot, right foot. */
  row: number;
  /** The model they work with unless you or the lead pick another one. */
  tier: Tier;
  /** Their colour in the terminal, on the floor and in the timesheet. */
  ink: string;
};

/** The whole team. These are the names they start with; visitors can rename them on the page or in the chat. */
export const STAFF: Person[] = [
  { id: "lead", kind: "lead", name: "Anh Hai", job: "Leads", body: "Reads your request, makes the task board, hands the work out and puts the result together.", never: "Never approves their own work", row: 6, tier: "opus", ink: "#7fd3ff" },
  { id: "gather", kind: "gather", name: "Tí", job: "Gathers", body: "Reads the request and your data, and writes down where every fact came from.", never: "Never guesses what is missing", row: 0, tier: "haiku", ink: "#62d98c" },
  { id: "analyse", kind: "analyse", name: "Tèo", job: "Analyses", body: "Compares, calculates and says what it means.", never: "Never changes the source data", row: 3, tier: "sonnet", ink: "#ff93a6" },
  { id: "make1", kind: "make", name: "Tủn 1", job: "Makes", body: "Writes, draws or builds one part. Two of them, so two parts can go on at once.", never: "Never touches the final result", row: 15, tier: "sonnet", ink: "#ffa866" },
  { id: "make2", kind: "make", name: "Tủn 2", job: "Makes", body: "The same job at the next desk.", never: "Never writes in someone else’s file", row: 9, tier: "sonnet", ink: "#ffdc5e" },
  { id: "review", kind: "review", name: "Bờm", job: "Checks", body: "Holds every part against its source, then the final result against the parts.", never: "Never fixes what is wrong", row: 12, tier: "sonnet", ink: "#bcb2ff" },
];

/** People you added and let go again. Yesterday's work still says who did it. */
const GONE = new Map<Role, Person>();
export const person = (id: Role): Person => STAFF.find((item) => item.id === id) ?? GONE.get(id) ?? { ...STAFF[3], id, name: "?" };
/** Everybody who can be given a part. */
export const workers = () => STAFF.filter(({ kind }) => kind !== "lead" && kind !== "review") as (Person & { kind: Kind })[];

export type Names = Record<Role, string>;
const FIRST = Object.fromEntries(STAFF.map(({ id, name }) => [id, name])) as Names;
const SAVED = "floor-six:names";
/** Longer than this and it no longer fits over a head. */
export const NAME_LENGTH = 12;
export const names = () => Object.fromEntries(STAFF.map(({ id, name }) => [id, name])) as Names;
const tidy = (name: unknown) => (typeof name === "string" ? name.normalize("NFC").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, NAME_LENGTH).trim() : "");
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const keepNames = () => { try { localStorage.setItem(SAVED, JSON.stringify(names())); if (owns().length) localStorage.setItem(MINE, JSON.stringify(owns())); } catch { /* private window */ } };

/** Gives someone another name, or their first one back when it is empty. False when a colleague already has it. */
export function rename(id: Role, wanted: string): boolean {
  const name = tidy(wanted) || FIRST[id];
  if (STAFF.some((item) => item.id !== id && same(item.name, name))) return false;
  person(id).name = name;
  keepNames();
  return true;
}
/** Everybody gets another name at once, so two of them can swap. */
export function renameAll(next: Names) {
  for (const item of STAFF) item.name = next[item.id] ?? item.name;
  keepNames();
}
/** Names from the page or from storage, checked before anyone uses them. Null when they do not make a team. */
export function readNames(value: unknown): Names | null {
  if (!value || typeof value !== "object") return null;
  const found = Object.fromEntries(STAFF.map(({ id }) => [id, tidy((value as Record<string, unknown>)[id]) || FIRST[id]])) as Names;
  return new Set(Object.values(found).map((name) => name.toLowerCase())).size === STAFF.length ? found : null;
}

/** Somebody you add: what they are good at comes down to one of the three kinds of work. */
export type Own = { id: OwnId; name: string; kind: Kind; body: string; never: string; /** Which of the six figures they look like, as the first row on the sheet. */ row: number };
export const OWN_TEXT = { body: 160, never: 80 };
export const FIGURES = [0, 3, 6, 9, 12, 15];
const KINDS_OF_WORK: Kind[] = ["gather", "analyse", "make"];
const INK: Record<OwnId, string> = { own1: "#5fe6d8", own2: "#ff9be8" };
const MINE = "floor-six:own";
const line = (value: unknown, most: number) => (typeof value === "string" ? value.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most).replace(/\p{Cs}/u, "").trim() : "");
/** Checked field by field, because it can come out of a file as well. Null when something is missing. */
export function readOwn(value: unknown): Own | null {
  if (!value || typeof value !== "object") return null;
  const it = value as Record<string, unknown>;
  const [name, body, never] = [tidy(it.name), line(it.body, OWN_TEXT.body), line(it.never, OWN_TEXT.never).replace(/[. ]+$/, "")];
  const kind = KINDS_OF_WORK.find((one) => one === it.kind);
  return isOwn(it.id) && name && body && never && kind && FIGURES.includes(it.row as number) ? { id: it.id, name, kind, body, never, row: it.row as number } : null;
}
export function readOwns(value: unknown): Own[] {
  const all = Array.isArray(value) ? value.flatMap((one) => readOwn(one) ?? []) : [];
  return all.filter(({ id }, i) => all.findIndex((one) => one.id === id) === i);
}
export const owns = (): Own[] => STAFF.flatMap(({ id, name, kind, body, never, row }) => (isOwn(id) ? [{ id, name, kind: kind as Kind, body, never, row }] : []));
export const freeDesk = (): OwnId | undefined => OWN.find((id) => !STAFF.some((item) => item.id === id));
/** Is this name still free? Nobody can be called by a name that two people have. */
export const isTaken = (name: string, but?: Role) => STAFF.some((item) => item.id !== but && same(item.name, tidy(name)));
function seatOwn(own: Own) {
  const made: Person = { ...own, job: "", tier: "sonnet", ink: INK[own.id] };
  const old = STAFF.find(({ id }) => id === own.id);
  if (old) Object.assign(old, made); else STAFF.push(made);
  FIRST[own.id] = own.name;
}
/** Adds somebody, or changes what they do. False when the name is taken or something is missing. */
export function putOwn(value: Own): boolean {
  const own = readOwn(value);
  if (!own || isTaken(own.name, own.id)) return false;
  seatOwn(own);
  keepNames();
  return true;
}
export function dropOwn(id: OwnId) {
  const at = STAFF.findIndex((item) => item.id === id);
  if (at < 0) return;
  GONE.set(id, STAFF.splice(at, 1)[0]);
  try { localStorage.setItem(MINE, JSON.stringify(owns())); } catch { /* private window */ }
  keepNames();
}
/** The names picked on an earlier visit, and the people added then. */
export function recall() {
  try {
    for (const own of readOwns(JSON.parse(localStorage.getItem(MINE) ?? "null"))) if (!isTaken(own.name, own.id)) seatOwn(own);
  } catch { /* nothing saved */ }
  try {
    const saved = readNames(JSON.parse(localStorage.getItem(SAVED) ?? "null"));
    if (saved) for (const item of STAFF) item.name = saved[item.id];
  } catch { /* nothing saved */ }
}
/** Everyone mentioned in a text. Longest names first, so “Tí” is not found inside “Tí 2”. */
export function mentioned(text: string): Person[] {
  let rest = text.normalize("NFC");
  return [...STAFF].sort((a, b) => b.name.length - a.name.length).filter(({ name }) => {
    const word = new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.-]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu");
    const next = rest.replace(word, "\n");
    const hit = next !== rest;
    rest = next;
    return hit;
  });
}
/** Written lines say {gather} or {review}; this puts today’s names in, all the way down and in what functions return. */
export function named<V>(value: V): V {
  if (typeof value === "string") return value.replace(/\{(\w+)\}/g, (all, id: string) => STAFF.find((item) => item.id === id)?.name ?? all) as V;
  if (typeof value === "function") return ((...args: unknown[]) => named((value as unknown as (...args: unknown[]) => unknown)(...args))) as V;
  if (Array.isArray(value)) return value.map(named) as V;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, named(item)])) as V;
  return value;
}
