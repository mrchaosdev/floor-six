import { STAFF, person, type Role } from "@/team/staff";
import type { Agent, Mate } from "./wire";

/** Which of the six on the sheet stands for an agent. */
const KNOWN: Record<string, Role> = { hai: "lead", ti: "gather", teo: "analyse", tun: "make1", bom: "review" };
const BY_ROLE: Record<Agent["role"], Role> = { lead: "lead", scout: "gather", coder: "make2", checker: "review" };
/** Whoever was hired has a number at the end. They borrow a body, in a colour of their own. */
const NEW: [Role, string][] = [["make2", "#ffdc5e"], ["gather", "#5fe6d8"], ["make1", "#ff9be8"], ["analyse", "#c8e66a"], ["make2", "#ffb8a0"]];
const newOne = (id: string) => NEW[(Number(/-(\d+)$/.exec(id)?.[1] ?? 1) - 1) % NEW.length];
export const faceOf = ({ id, role }: Pick<Agent, "id" | "role">): Role => KNOWN[id] ?? (role === "coder" ? newOne(id)[0] : BY_ROLE[role]) ?? "make2";
/** The agents that a plan names before they came in. */
const NAMES: Record<string, string> = { hai: "Anh Hai", ti: "Tí", teo: "Tèo", tun: "Tủn", bom: "Bờm" };
/** The names that the person gave them. */
export const knowCrew = (mates: Mate[]) => { for (const { id, name } of mates) NAMES[id] = name; };
export const callOf = (id: string, agents: Agent[] = []) => agents.find((agent) => agent.id === id)?.name ?? NAMES[id] ?? id;
export const inkOf = (agent: Pick<Agent, "id" | "role"> | undefined) => (!agent ? STAFF[0].ink : agent.id in KNOWN || agent.role !== "coder" ? person(faceOf(agent)).ink : newOne(agent.id)[1]);
