import { useEffect, useRef, useState } from "react";
import { FINAL, type Director, type Plan, type View } from "@/team/director";
import { keepJob, pastJobs, versionOf, type Finished } from "@/team/past";
import { DESK } from "./desk";

/** What you wrote on the papers belongs on the table too, so a later change builds on it. */
export function wrote(director: Director, plan: Plan, { final, parts }: Finished) {
  const papers = director.papers;
  if (papers[FINAL]) Object.assign(papers[FINAL], { output: final, mine: true });
  for (const { id, file } of plan.job.tasks) { const part = parts.find((it) => it.file === file); if (part && papers[id]) papers[id].output = part.output; }
}

/** The job that just ended, as something to take along. It is kept in this browser too, unless the page was playing the example by itself. */
export function useFinished(director: Director, view: View, desks: typeof DESK.now): Finished | null {
  const [job, setJob] = useState<Finished | null>(null);
  const start = useRef({ job: -1, at: 0 });
  const { phase, plan, live } = view;
  const ready = phase === "done" && plan?.status[FINAL] === "done";
  useEffect(() => {
    const final = director.papers[FINAL]?.output;
    if (!ready || !plan || !final || !desks) { setJob(null); return; }
    // A change you ask for afterwards belongs to the same job, so it replaces the first version.
    if (start.current.job !== view.job) start.current = { job: view.job, at: Date.now() };
    // Made anew, by another number or by a real model? The version you wrote on stays in the list by itself.
    const old = pastJobs().find(({ at }) => at === start.current.at);
    const mine = Boolean(old?.edited && old.ask === plan.job.ask && director.papers[FINAL]?.mine);
    if (old?.edited && !mine) start.current = { job: view.job, at: Date.now() };
    const it: Finished = { ask: plan.job.ask, lang: plan.job.lang, real: live, at: start.current.at, final, parts: desks.finished(director, plan), prompt: desks.toPrompt(plan, !view.away.includes("review")), steps: desks.partPrompts(plan), ...(mine ? { edited: true } : {}) };
    // Changed by a sentence: the version before it stays, to hold the two next to each other.
    const first = old && JSON.stringify(versionOf(old)) !== JSON.stringify(versionOf(it)) ? versionOf(old) : old?.before;
    if (first) it.before = first;
    setJob(it);
    if (!director.auto) keepJob(it);
  }, [ready, plan, desks]);
  return job;
}
