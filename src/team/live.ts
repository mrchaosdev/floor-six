import { onCall } from "./crew";
import { takeToken } from "@/dev/door";
import type { Lang } from "./jobs";
import { MAKERS, type Maker, type Tier } from "./staff";

const URL = "/api/floor-six";
/** The server puts its problems in the language you are reading. */
export const at = (lang: Lang) => (lang === "vi" ? `${URL}?lang=vi` : URL);

/** The server of 3AM answers only the page that it opened itself, and that one has a token. */
export function signed(headers: Record<string, string>): Record<string, string> {
  const token = typeof globalThis.location?.hash === "string" ? takeToken() : null;
  return token ? { ...headers, "x-floor-six-token": token } : headers;
}

/** One of your own APIs, for Tí and the others to read. */
export type Source = { name: string; url: string; about: string; header?: string; secret?: string;
  /** A file you added: its words, read on this computer. Then there is no address. */
  text?: string };
/** Any API that talks like OpenAI, for the maker called “other”. Its key sits with the other keys. */
export type Other = { url: string; model: string };
/** What you typed into the form. It lives in this tab only, and goes along with every request to your own server. */
export const connection: { keys: Partial<Record<Maker, string>>; other?: Other; sources: Source[]; files: Source[] } = { keys: {}, sources: [], files: [] };

export type Server = { live: boolean; reason?: string; local: boolean; sources: string[]; makers?: Record<Maker, { live: boolean; reason?: string }>; models?: Record<Maker, Record<Tier, string>> };
/** Who can be put to work. */
export const connected = (server: Server | null | undefined): Maker[] => MAKERS.filter((maker) => server?.makers?.[maker].live);

/** GitHub Pages runs no server, so nothing is asked there, and no key that somebody typed goes there. */
const isStatic = () => /\.github\.io$/.test(globalThis.location?.hostname ?? "");

/** Is there a server behind the page, and which makers can it reach? */
export async function liveReady(lang: Lang = "en"): Promise<Server | null> {
  if (isStatic()) return null;
  try {
    const response = await fetch(at(lang), Object.keys(connection.keys).length || connection.other ? { method: "POST", headers: signed({ "content-type": "application/json" }), body: JSON.stringify({ step: "ready", keys: connection.keys, other: connection.other }) } : { headers: signed({ accept: "application/json" }) });
    // On a static host this address answers with the page itself.
    if (!response.headers.get("content-type")?.includes("application/json")) return null;
    const answer = (await response.json()) as Server & { error?: string };
    // 3AM without a token, or with prepared answers, says no in its own words.
    if (!answer.error && typeof answer.live !== "boolean") return null;
    return answer.error ? { live: false, reason: answer.error, local: false, sources: [] } : answer;
  } catch {
    return null;
  }
}

/** The models at an address of your own, to pick from. Empty when it cannot say. */
export async function listModels(other: Other, key?: string): Promise<string[]> {
  if (isStatic()) return [];
  try {
    const response = await fetch(URL, { method: "POST", headers: signed({ "content-type": "application/json" }), body: JSON.stringify({ step: "models", other, keys: { other: key || undefined } }) });
    return ((await response.json()) as { models?: string[] }).models ?? [];
  } catch {
    return [];
  }
}

/** Reads one source once, so you know it works before a job needs it. */
export async function trySource(source: Source, lang: Lang = "en"): Promise<{ sample?: string; error?: string }> {
  const nobody = { error: lang === "vi" ? "Trang này không có máy chủ phía sau." : "There is no server behind this page." };
  if (isStatic()) return nobody;
  try {
    const response = await fetch(at(lang), { method: "POST", headers: signed({ "content-type": "application/json" }), body: JSON.stringify({ step: "source", sources: [source] }) });
    if (!response.headers.get("content-type")?.includes("application/json")) return nobody;
    return (await response.json()) as { sample?: string; error?: string };
  } catch {
    return { error: lang === "vi" ? "Máy chủ không trả lời." : "The server did not answer." };
  }
}

/** Real agents. What talks to the server is fetched when the first of them gets something to do. */
export const liveCrew = onCall(true, () => import("./liveCrew").then((it) => it.realCrew));
