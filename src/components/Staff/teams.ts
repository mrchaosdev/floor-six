import { MAKERS, STAFF, type Maker, type Role } from "@/team/staff";

const everyone = (maker: Maker) => Object.fromEntries(STAFF.map(({ id }) => [id, maker])) as Record<Role, Maker>;
/** Teams to pick with one click. In the mixed one nobody is checked by their own maker. */
export const teams = (): { id: Maker | "mix"; makers: Record<Role, Maker> }[] => [
  ...MAKERS.map((id) => ({ id, makers: everyone(id) })),
  { id: "mix", makers: { lead: "claude", gather: "gemini", analyse: "claude", make1: "claude", make2: "gemini", review: "gpt", own1: "claude", own2: "gemini" } },
];
/** The three big ones always have a button. The others get one once they are really connected, so the row stays short. */
export const teamsFor = (connected: readonly Maker[]) => teams().filter(({ id }) => ["claude", "gpt", "gemini", "mix", ...connected].includes(id));
