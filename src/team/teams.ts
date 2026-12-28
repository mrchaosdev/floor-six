import type { Director, View } from "./director";
import { MAKERS, STAFF, TIERS, names, readNames, renameAll, type Maker, type Names, type Role, type Tier } from "./staff";
import { placeOf } from "./share";

/** A team you kept: who is called what, who works with which model, and who has the day off. It goes by role, so another name or model today does it no harm. */
export type Team = { name: string; names: Names; makers: Record<Role, Maker>; tiers: Record<Role, Tier>; away: Role[] };

const KEY = "floor-six:teams";
export const TEAM_LIMIT = 12;
export const TEAM_NAME = 40;
const title = (value: unknown) => (typeof value === "string" ? value.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, TEAM_NAME).replace(/\p{Cs}/u, "").trim() : "");
const each = <T>(read: (id: Role, i: number) => T) => Object.fromEntries(STAFF.map(({ id }, i) => [id, read(id, i)])) as Record<Role, T>;

/** Null when it is no team. A model or a maker that is gone since makes room for the one this person starts with. */
export function readTeam(value: unknown): Team | null {
  if (!value || typeof value !== "object") return null;
  const it = value as Record<string, unknown>;
  const [name, called] = [title(it.name), readNames(it.names)];
  if (!name || !called) return null;
  const of = (part: unknown, id: Role) => (part && typeof part === "object" && Object.hasOwn(part, id) ? (part as Record<string, unknown>)[id] : undefined);
  return {
    name, names: called,
    makers: each((id) => MAKERS.find((maker) => maker === of(it.makers, id)) ?? "claude"),
    tiers: each((id) => TIERS.find((tier) => tier === of(it.tiers, id)) ?? STAFF.find((item) => item.id === id)!.tier),
    // Somebody has to lead.
    away: STAFF.flatMap(({ id }) => (id !== "lead" && Array.isArray(it.away) && it.away.includes(id) ? [id] : [])),
  };
}
export const teamOf = ({ makers, models, away }: Pick<View, "makers" | "models" | "away">, name: string): Team => ({ name: title(name), names: names(), makers: { ...makers }, tiers: { ...models }, away: [...away] });
/** The same people on the same models. What the team is called makes no difference. */
export const sameTeam = (one: Team, other: Team) => STAFF.every(({ id }) => one.names[id] === other.names[id] && one.makers[id] === other.makers[id] && one.tiers[id] === other.tiers[id] && one.away.includes(id) === other.away.includes(id));

export function savedTeams(): Team[] {
  try { const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(list) ? list.flatMap((one) => readTeam(one) ?? []).slice(0, TEAM_LIMIT) : []; } catch { return []; }
}
/** What is kept afterwards: the same as before when the browser refuses. */
function write(list: Team[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* full, or a private window */ }
  return savedTeams();
}
/** Newest first. The same name again takes the place of the old one. With a full shelf nothing is pushed off it. */
export function saveTeam(team: Team): Team[] {
  const others = savedTeams().filter(({ name }) => name !== team.name);
  return others.length < TEAM_LIMIT ? write([team, ...others]) : savedTeams();
}
export const dropTeam = (name: string) => write(savedTeams().filter((team) => team.name !== name));

/** Puts a team on the floor. */
export function takeTeam(director: Director, team: Team) {
  // All at once, because two of them may have swapped names.
  renameAll(team.names);
  director.rename("lead", team.names.lead);
  // The lead comes first: nobody gets a bigger model than the lead.
  for (const { id } of STAFF) director.setModel(id, team.tiers[id], team.makers[id]);
  for (const { id } of STAFF) if (director.view.away.includes(id) !== team.away.includes(id)) director.setHired(id, !team.away.includes(id));
}

const MARK = "#team=";
/** Chat apps leave a - or _ at the end out of the link, so it ends in a letter. */
const END = "z";
export function toTeamLink(team: Team, at: Pick<Location, "hostname" | "origin" | "pathname"> = location): string {
  const bytes = new TextEncoder().encode(JSON.stringify(team));
  const place = placeOf(at);
  return `${/team\/$/.test(place) ? place : `${place}team/`}${MARK}${btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}${END}`;
}
/** Null when the address holds no team, "broken" when it holds one that cannot be read. Anyone can write a link, so nothing in it is trusted. */
export function fromTeamHash(hash: string): Team | "broken" | null {
  if (!hash.startsWith(MARK)) return null;
  try {
    const code = hash.slice(MARK.length);
    if (!code.endsWith(END) || code.length > 4000) return "broken";
    const bytes = Uint8Array.from(atob(code.slice(0, -1).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    return readTeam(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))) ?? "broken";
  } catch { return "broken"; }
}
