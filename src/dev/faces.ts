import { STAFF, person, type Role } from "@/team/staff";
import type { Agent } from "./wire";

/** Which of the six on the sheet stands for an agent. */
const KNOWN: Record<string, Role> = { hai: "lead", ti: "gather", teo: "analyse", tun: "make1", bom: "review" };
const BY_ROLE: Record<Agent["role"], Role> = { lead: "lead", scout: "gather", coder: "make2", checker: "review" };
export const faceOf = ({ id, role }: Pick<Agent, "id" | "role">): Role => KNOWN[id] ?? BY_ROLE[role] ?? "make2";
/** The agents that a plan names before they came in. */
const NAMES: Record<string, string> = { hai: "Anh Hai", ti: "Tí", teo: "Tèo", tun: "Tủn", bom: "Bờm" };
export const callOf = (id: string, agents: Agent[] = []) => agents.find((agent) => agent.id === id)?.name ?? NAMES[id] ?? id;
export const inkOf = (agent: Pick<Agent, "id" | "role"> | undefined) => (agent ? person(faceOf(agent)).ink : STAFF[0].ink);
