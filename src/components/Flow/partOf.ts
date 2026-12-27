import type { Plan } from "@/team/director";
import type { Role } from "@/team/staff";

/** What to open for a person: the part they are on, else their first one. */
export function partOf(plan: Plan, who: Role): string {
  if (who === "review") return "review";
  const own = plan.job.tasks.filter((task) => plan.owner[task.id] === who);
  return (own.find((task) => !["todo", "done"].includes(plan.status[task.id])) ?? own[0])?.id ?? "lead";
}
