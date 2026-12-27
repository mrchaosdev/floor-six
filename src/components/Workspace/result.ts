import type { Director, Plan } from "@/team/director";

/** The papers that are done, in the order of the split. */
export const finished = (director: Director, plan: Plan) => plan.job.tasks.flatMap(({ id, file }) => { const output = director.papers[id]?.output; return output ? [{ file, output }] : []; });
