import { useCallback, useEffect, useRef, useState } from "react";
import type { Link } from "./client";
import { knowCrew } from "./faces";
import type { Crew, Mate, PutCrew, Role, Skill } from "./wire";

/** The team as the person set it up. Nothing until it is known, or when this server has none. */
export type CrewDesk = { crew: Crew | null; /** Changes it at once, and takes that back when the server says no. */ change(how: (old: PutCrew) => PutCrew): void; /** Reads it anew, for when other models can be chosen. */ again(): void };

export function useCrew(link: Link, tell: (error: unknown) => void): CrewDesk {
  const [crew, setCrew] = useState<Crew | null>(null);
  const now = useRef(crew);
  const line = useRef(Promise.resolve());
  const show = useCallback((next: Crew) => { now.current = next; knowCrew(next.mates); setCrew(next); }, []);
  const load = useCallback(() => link.call<Crew>("GET", "/crew").then(show), [link, show]);
  useEffect(() => { load().catch(() => { /* A server without jobs has no team either. */ }); }, [load]);
  const change = useCallback((how: (old: PutCrew) => PutCrew) => {
    const old = now.current;
    if (!old) return;
    const next = { ...old, ...how({ mates: old.mates, skills: old.skills }) };
    show(next);
    // One after the other, so that the last change is the one that stays.
    line.current = line.current.then(() => link.call<Crew>("PUT", "/crew", { mates: next.mates, skills: next.skills.filter(({ from }) => from === "own") } satisfies PutCrew))
      .then((kept) => { if (now.current === next) show(kept); }, async (error) => { tell(error); await load().catch(tell); });
  }, [link, show, load, tell]);
  const again = useCallback(() => { load().catch(tell); }, [load, tell]);
  return { crew, change, again };
}

export const withMate = (crew: PutCrew, id: string, how: (mate: Mate) => Mate): PutCrew => ({ ...crew, mates: crew.mates.map((mate) => (mate.id === id ? how(mate) : mate)) });
/** Gives somebody a skill or takes it away. One that is not in the team yet comes in with it. */
export const toggle = (crew: PutCrew, id: string, skill: Skill): PutCrew => withMate(
  crew.skills.some((one) => one.id === skill.id) ? crew : { ...crew, skills: [...crew.skills, skill] }, id,
  (mate) => ({ ...mate, skills: mate.skills.includes(skill.id) ? mate.skills.filter((one) => one !== skill.id) : [...mate.skills, skill.id] }),
);
export const dropSkill = (crew: PutCrew, id: string): PutCrew => ({ mates: crew.mates.map((mate) => ({ ...mate, skills: mate.skills.filter((one) => one !== id) })), skills: crew.skills.filter((one) => one.id !== id) });

export const MOST_CODERS = 6, LONGEST_NAME = 12;
export const freeId = (taken: string[], start: string) => { for (let n = 1; ; n++) if (!taken.includes(`${start}-${n}`)) return `${start}-${n}`; };
/** The ones who were there first. */
const FIRST = [["teo", "Tèo"], ["tun", "Tủn"], ["ti", "Tí"]];
/** One more who writes code, before the checker. Whoever was sent home comes back first. `busy` are at work, so nobody new gets their id. */
export function hire(crew: PutCrew, names: string[], model: string, busy: string[]): PutCrew {
  const taken = crew.mates.map(({ name }) => name.toLowerCase());
  const back = FIRST.find(([id, name]) => !crew.mates.some((mate) => mate.id === id) && !taken.includes(name.toLowerCase()));
  const id = back?.[0] ?? freeId([...crew.mates.map((mate) => mate.id), ...busy], "moi");
  const name = back?.[1] ?? names.find((one) => !taken.includes(one.toLowerCase())) ?? id;
  const at = crew.mates.findIndex(({ role }) => role === "checker");
  return { ...crew, mates: [...crew.mates.slice(0, at), { id, name, role: "coder", model, skills: [] }, ...crew.mates.slice(at)] };
}

/** About how many tokens a text is. Letters with marks take more of them. */
export const tokensIn = (text: string) => Math.ceil([...text].reduce((sum, letter) => sum + (letter < "\u0080" ? 0.27 : 0.6), 0));

const PROMPTS = {
  lead: () => import("../../server/crates/floor-team/prompts/lead.md?raw"), coder: () => import("../../server/crates/floor-team/prompts/coder.md?raw"), checker: () => import("../../server/crates/floor-team/prompts/checker.md?raw"),
  common: () => import("../../server/crates/floor-team/prompts/common.md?raw"), skills: () => import("../../server/crates/floor-team/prompts/skills.md?raw"),
};
/** What a model is told before anything else, put together as in `floor-team/src/crew.rs`. */
export async function toldTo(role: Role, skills: Skill[]): Promise<string> {
  const read = async (name: keyof typeof PROMPTS) => (await PROMPTS[name]()).default;
  const own = await read(role === "scout" ? "coder" : role);
  return `${own}\n${await read("common")}${skills.length ? `\n${await read("skills")}\n${skills.map(({ text }) => text.trim()).join("\n\n---\n\n")}\n` : ""}`.replaceAll("\r\n", "\n");
}
