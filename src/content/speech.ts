import type { Lang } from "../team/jobs";
import type { Words } from "./words";
import type { Workspace } from "./workspace";

/** All that is said in one language. Only the one you read is there when the page opens, the other one follows. */
export type Speech = { words: Words; workspace: Workspace };
const HERE: Partial<Record<Lang, Speech>> = {};
const FETCH: Record<Lang, () => Promise<{ speech: Speech }>> = { en: () => import("./en"), vi: () => import("./vi") };

export const spoken = (lang: Lang) => Boolean(HERE[lang]);
export async function loadSpeech(lang: Lang): Promise<Speech> { return (HERE[lang] ??= (await FETCH[lang]()).speech); }
/** Until a language is there, the other one is better than nothing. */
export const speech = (lang: Lang): Speech => HERE[lang] ?? HERE.en ?? HERE.vi!;
