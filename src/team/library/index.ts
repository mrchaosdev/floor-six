import type { Lang, ScriptedJob } from "../jobs";
import { readFacts, short } from "./facts";
import { describe, kitOf, toTasks, type Built, type Kit } from "./kit";
import type { LibraryKind } from "./match";
import { LIFE } from "./life";
import { HOME } from "./home";
import { OFFICE } from "./office";
import { WORK } from "./work";
import { FAMILY } from "./family";

const ALL: Record<LibraryKind, (k: Kit) => Built> = { ...LIFE, ...WORK, ...HOME, ...OFFICE, ...FAMILY };

/** A worked example for an everyday job, filled in with whatever numbers the visitor gave. */
export function fromLibrary(kind: LibraryKind, ask: string, lang: Lang): ScriptedJob & { lang: Lang } {
  const { parts, assumed, summary, todo } = ALL[kind](kitOf(readFacts(ask, lang)));
  return { ask, lang, plan: describe(parts, lang === "vi"), assumed: assumed.filter(Boolean), tasks: toTasks(parts, lang), final: { type: "final", title: short(ask.trim().split("\n", 1)[0], 90), summary, review: todo } };
}
