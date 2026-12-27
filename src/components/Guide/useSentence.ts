import { useEffect, useRef, useState } from "react";
import type { View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { workspace } from "@/content/workspace";

/** Which of the six things is going on, or -1 before there is a job. */
function stepOf({ phase, plan }: View): number {
  if (phase === "planning") return 0;
  if (phase === "asking") return 1;
  if (phase === "merging") return 4;
  if (phase === "done") return 5;
  if (phase !== "working" || !plan) return -1;
  return Object.values(plan.status).some((status) => status === "checking" || status === "fixing") ? 3 : 2;
}

/** Long enough to read a sentence before the next one takes its place. */
const HOLD = 4500;

/** One plain sentence on what is going on right now and why it is done that way. */
export function useSentence(view: View): string {
  const real = stepOf(view);
  const [now, setNow] = useState(real);
  const since = useRef(-HOLD);
  useEffect(() => {
    if (real === now) return;
    // Your yes and the end of a job are not worth waiting for.
    const wait = real <= 1 || real === 5 ? 0 : Math.max(0, HOLD - (performance.now() - since.current));
    const timer = setTimeout(() => { since.current = performance.now(); setNow(real); }, wait);
    return () => clearTimeout(timer);
  }, [real, now]);
  if (now < 0) return "";
  return now === 5 && view.away.includes("review") ? lesson(view.look.lang).unchecked : workspace(view.look).now[now];
}
