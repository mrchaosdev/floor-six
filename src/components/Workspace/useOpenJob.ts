import { useEffect, useRef, useState } from "react";
import type { Director, View } from "@/team/director";
import { keepOpen, keptJob, type Kept } from "@/team/kept";

/** The job that was cut off when this page last closed. While one is running it is written down, part by part. */
export function useOpenJob(director: Director, view: View): [Kept | null, () => void] {
  const [open, setOpen] = useState(keptJob);
  const busy = useRef(false);
  const { phase, plan } = view;
  useEffect(() => {
    const now = director.auto ? null : director.unfinished();
    if (now) { busy.current = true; keepOpen(now); setOpen(null); return; }
    // Finished, or dropped by you. One that broke by itself stays, and so does one from before.
    if (!busy.current || (phase !== "done" && !(phase === "idle" && !plan))) return;
    busy.current = false;
    keepOpen(null);
  }, [director, phase, plan]);
  return [open, () => { keepOpen(null); setOpen(null); }];
}
