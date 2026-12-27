import { FINAL, type Director, type Plan } from "@/team/director";
import { toMarkdown } from "@/team/outputs";

export const finished = (director: Director, plan: Plan) => plan.job.tasks.flatMap(({ id, file }) => { const output = director.papers[id]?.output; return output ? [{ file, output }] : []; });

export function save(director: Director, plan: Plan) {
  const final = director.papers[FINAL]?.output;
  if (!final) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([toMarkdown(final, finished(director, plan))], { type: "text/markdown" }));
  link.download = "result.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
