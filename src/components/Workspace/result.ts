import { useEffect, useRef, useState } from "react";
import { partPrompts, toPrompt } from "@/content/lesson";
import { FINAL, type Director, type Plan, type View } from "@/team/director";
import { keepJob, pastJobs, type Finished } from "@/team/past";

export const finished = (director: Director, plan: Plan) => plan.job.tasks.flatMap(({ id, file }) => { const output = director.papers[id]?.output; return output ? [{ file, output }] : []; });

/** What you wrote on the papers belongs on the table too, so a later change builds on it. */
export function wrote(director: Director, plan: Plan, { final, parts }: Finished) {
  const papers = director.papers;
  if (papers[FINAL]) Object.assign(papers[FINAL], { output: final, mine: true });
  for (const { id, file } of plan.job.tasks) { const part = parts.find((it) => it.file === file); if (part && papers[id]) papers[id].output = part.output; }
}

/** The job that just ended, as something to take along. It is kept in this browser too, unless the page was playing the example by itself. */
export function useFinished(director: Director, view: View): Finished | null {
  const [job, setJob] = useState<Finished | null>(null);
  const start = useRef({ job: -1, at: 0 });
  const { phase, plan, live } = view;
  const ready = phase === "done" && plan?.status[FINAL] === "done";
  useEffect(() => {
    const final = director.papers[FINAL]?.output;
    if (!ready || !plan || !final) { setJob(null); return; }
    // A change you ask for afterwards belongs to the same job, so it replaces the first version.
    if (start.current.job !== view.job) start.current = { job: view.job, at: Date.now() };
    // Made anew, by another number or by a real model? The version you wrote on stays in the list by itself.
    const old = pastJobs().find(({ at }) => at === start.current.at);
    const mine = Boolean(old?.edited && old.ask === plan.job.ask && director.papers[FINAL]?.mine);
    if (old?.edited && !mine) start.current = { job: view.job, at: Date.now() };
    const it: Finished = { ask: plan.job.ask, lang: plan.job.lang, real: live, at: start.current.at, final, parts: finished(director, plan), prompt: toPrompt(plan, !view.away.includes("review")), steps: partPrompts(plan), ...(mine ? { edited: true } : {}) };
    setJob(it);
    if (!director.auto) keepJob(it);
  }, [ready, plan]);
  return job;
}
