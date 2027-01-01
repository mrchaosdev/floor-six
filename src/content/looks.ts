import type { Lang } from "../team/jobs";
import type { Six, Tier } from "../team/staff";
import type { Status } from "../team/director";
import { BASE } from "../lib/address";
import { placeAt, type PageId } from "./pages";
import { loadSpeech } from "./speech";
import type { Words } from "./words";
import type { Workspace } from "./workspace";

/**
 * Three ways to show the same team: an office, a cornfield at three in the morning, and the yard of Phú Ông, the rich landlord from the
 * Vietnamese folk rhyme about Bờm, who turned down oxen and ponds for a ball of sticky rice.
 * In the yard you are the landlord, and the joke is on you.
 * Each is a file in `looks/`, fetched when it is shown.
 */
export type Look = {
  id: "office" | "farm" | "night"; name: string; brand: string;
  /** What they mutter when hurried, shout on strike and say when treated. The first one is the lead’s, or the checker’s. */
  grumbles: string[];
  /** How much hurrying they take before they stop. Everyone at once counts double. */
  patience: number; strike: [string, string]; thanks: [string, string];
  lang: Lang; hello: string;
  /** What the lead and the work section say here in other words than usual. */
  words?: Partial<Words>; desk?: Partial<Workspace>;
  /** Jobs to try first, word for word as in `team/samples.ts`. */
  jobs: string[];
  /** What people say out loud. */
  said: { ok: string; good: string; notYet: string; fixed: string; here: string; waiting: (who: string) => string; doing: (doing: string) => string; checking: string; merging: string; changing: string;
    /** In the log. */
    waits: (files: string[]) => string; takes: (file: string) => string; up: (tier: string) => string; fresh: string; result: string };
  tier: Record<Tier, string>;
  /** The people you added speak for themselves, in `team/staff.ts`. */
  people: Record<Six, { job: string; body: string; never: string }>;
  ui: {
    links: [PageId, string][]; title: string; intro: string; chat: string; scripted: string; live: string; script: string; connect: string; room: string;
    placeholder: string; busyPlaceholder: string; run: string; download: string; try: string; all: string; idle: string; hurry: string; treat: string;
    board: string; papers: string; head: [string, string, string, string, string, string]; check: string; checkGoal: string; merge: string; mergeGoal: string; last: string; lastGoal: string; assumed: string; every: string;
    empty: string; status: Record<Status, string>; reading: string; notStarted: string; waitsFor: string; unchecked: string; review: string; result: string; open: string; close: string;
    sheetTitle: string; sheetIntro: string; kinds: Record<"plan" | "work" | "check" | "fix" | "wait", string>; together: [string, string, string]; liveNote: string; scriptNote: string;
    staffTitle: string; staffIntro: string; rename: string; model: string; price: (read: string, write: string) => string; off: string; back: string; neverOff: string; before: string; askMe: string; justRun: string;
    apiTitle: string; apiIntro: string; keyHint: string; connectIt: string; connected: string; forget: string; noServer: string; dataTitle: string; dataIntro: string; name: string; url: string; about: string; aboutHint: string; header: string; secret: string; add: string; testing: string; answers: string; remove: string; notLocal: string;
    askedTitle: string; asked: [string, string][]; foot: string; made: string;
  };
  colors: Record<string, string>;
};

/** Which look, before it is fetched. */
export type LookName = Pick<Look, "id" | "lang" | "name">;
export const LOOKS: Record<Look["id"], LookName> = { office: { id: "office", lang: "en", name: "Office" }, farm: { id: "farm", lang: "vi", name: "Phú Ông" }, night: { id: "night", lang: "vi", name: "3AM" } };
export const OFFICE_VI: LookName = { id: "office", lang: "vi", name: "Văn phòng" };

type Shown = Look["id"] | "officeVi";
const HERE: Partial<Record<Shown, Look>> = {};
const FETCH: Record<Shown, () => Promise<Look>> = {
  office: () => import("./looks/office").then((it) => it.OFFICE), officeVi: () => import("./looks/officeVi").then((it) => it.OFFICE_VI),
  farm: () => import("./looks/farm").then((it) => it.FARM), night: () => import("./looks/night").then((it) => it.NIGHT),
};
/** Only the office speaks two languages. */
const shown = (id: Look["id"], lang: Lang): Shown => (id === "office" && lang === "vi" ? "officeVi" : id);
/** The same scene in the same language, with the names as they were written. Null while it is not there yet. */
export const lookOf = (id: Look["id"], lang: Lang): Look | null => HERE[shown(id, lang)] ?? null;
export async function loadLook({ id, lang }: Pick<Look, "id" | "lang">): Promise<Look> {
  const key = shown(id, lang);
  const [look] = await Promise.all([HERE[key] ?? FETCH[key](), loadSpeech(key === "office" ? "en" : "vi")]);
  return (HERE[key] = look);
}

const CHOSEN = "floor-six:look";
/** The look and the language you picked, so a reload does not take them away. */
export function chooseLook({ id, lang }: Pick<Look, "id" | "lang">) {
  try { localStorage.setItem(CHOSEN, JSON.stringify({ id, lang })); } catch { /* private window */ }
}
function chosenLook(): LookName | null {
  try {
    const it = JSON.parse(localStorage.getItem(CHOSEN) ?? "null") as { id?: unknown; lang?: unknown } | null;
    const found = Object.values(LOOKS).find(({ id }) => id === it?.id);
    return found && (it?.lang === "vi" || it?.lang === "en") ? (found.id === "office" && it.lang === "vi" ? OFFICE_VI : found) : null;
  } catch { return null; }
}
/** The one the address asks for: ?look=night, ?look=farm. */
function askedLook(): LookName | null {
  const query = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
  const asked = query.get("look") ?? (query.get("dev") === "1" ? "night" : null);
  return Object.values(LOOKS).find(({ id }) => id === asked) ?? null;
}
/** The page of a job is written in one language, so everything around it is too. */
function spokenHere(): Lang | null {
  const place = typeof location === "undefined" ? null : placeAt(location.pathname, BASE);
  return place && typeof place !== "string" ? place.lang : null;
}
export const officeIn = (lang: Lang) => (lang === "vi" ? OFFICE_VI : LOOKS.office);
/** Which one to open with: what the address says, what you picked before, or else the office in the language of your browser. */
export function firstLook(): LookName {
  const lang = spokenHere();
  const look = askedLook() ?? chosenLook();
  return lang ? (look?.lang === lang ? look : officeIn(lang)) : look ?? usualLook();
}
const usualLook = () => (typeof navigator !== "undefined" && /^vi\b/i.test(navigator.language ?? "") ? OFFICE_VI : LOOKS.office);
