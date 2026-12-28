import type { Job } from "./jobs";
import { KINDS, OWN_LIMIT, TYPES, type OwnPart, type OwnPlan, type OwnType } from "./own";
import type { Kind } from "./staff";

/** A plan as a link. It sits behind the #, and browsers never send that part to a server. */
const MARK = "#plan=";
/** Chat apps leave a - or _ at the end out of the link, so it ends in a letter. */
const END = "z";
/** Nobody else can open a link to your own computer, so from there it goes to the public page. */
const PUBLIC = "https://mrchaosdev.github.io/floor-six/";

type Packed = [version: 1, ask: string, parts: [title: string, goal: string, kind: number, type: number, needs: number[]][]];

export function toHash({ ask, parts }: OwnPlan): string {
  const packed: Packed = [1, ask.trim(), parts.map((part) => [part.title.trim(), part.goal.trim(), KINDS.indexOf(part.kind), TYPES.indexOf(part.type), part.needs.map((id) => parts.findIndex((other) => other.id === id))])];
  return MARK + pack(packed);
}

/** Anything small, as letters that survive in a link. */
export const pack = (value: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") + END;
/** Throws when a piece of it is missing. */
export function unpack(code: string): unknown {
  if (!code.endsWith(END)) throw new TypeError("cut off");
  const bytes = Uint8Array.from(atob(code.slice(0, -1).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

type Place = Pick<Location, "hostname" | "origin" | "pathname">;
/** The page a link should open. */
export const placeOf = ({ hostname, origin, pathname }: Place) => (/^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(hostname) ? PUBLIC : origin + pathname);
export const toLink = (plan: OwnPlan, at: Place = location): string => placeOf(at) + toHash(plan);

const text = (value: unknown, most: number) => { if (typeof value !== "string") throw new TypeError("not a text"); return value.trim().slice(0, most); };

/** Null when the address holds no plan, "broken" when it holds one that cannot be read. Anyone can write a link, so nothing in it is trusted. */
export function fromHash(hash: string): OwnPlan | "broken" | null {
  if (!hash.startsWith(MARK)) return null;
  try {
    const [version, ask, parts] = unpack(hash.slice(MARK.length)) as Packed;
    if (version !== 1 || !Array.isArray(parts) || !parts.length || parts.length > OWN_LIMIT) return "broken";
    const plan: OwnPlan = {
      ask: text(ask, 300),
      parts: parts.map(([title, goal, kind, type, needs], i): OwnPart => {
        if (![kind, type].every(Number.isInteger) || !KINDS[kind] || !TYPES[type] || !needs.every((n) => Number.isInteger(n) && n >= 0 && n < i)) throw new TypeError("not a part");
        return { id: `own-${i + 1}`, title: text(title, 60), goal: text(goal, 140), kind: KINDS[kind], type: TYPES[type], needs: [...new Set(needs)].map((n) => `own-${n + 1}`) };
      }),
    };
    return plan.ask && plan.parts.every((part) => part.title) ? plan : "broken";
  } catch { return "broken"; }
}

/** The plan behind a job, if somebody wrote it themselves. */
export function planOf({ ask, tasks }: Job): OwnPlan | null {
  if (!tasks.length || !tasks.every(({ id }) => id.startsWith("own-"))) return null;
  return { ask, parts: tasks.map(({ id, title, goal, who, type, needs }) => ({ id, title, goal, kind: (who === "make1" || who === "make2" ? "make" : who) as Kind, type: type as OwnType, needs })) };
}

/** Parts that can run at the same time, one group after the other. */
export function waves({ parts }: OwnPlan): number[][] {
  const depth: number[] = [];
  parts.forEach((part, i) => { depth[i] = Math.max(0, ...part.needs.map((id) => depth[parts.findIndex((other) => other.id === id)] + 1)); });
  return Array.from({ length: Math.max(...depth) + 1 }, (_, n) => depth.flatMap((at, i) => (at === n ? [i] : [])));
}
