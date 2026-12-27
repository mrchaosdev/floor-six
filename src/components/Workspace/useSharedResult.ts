import { useEffect, useState } from "react";
import type { Finished } from "@/team/past";
import { SHARED } from "./desk";

const there = () => location.hash.startsWith("#result=");
/** The result in the address, until it is closed. Whoever comes without one does not fetch the code that reads it. */
export function useSharedResult() {
  const [coming, setComing] = useState(there);
  const [job, setJob] = useState<Finished | "broken" | null>(null);
  useEffect(() => {
    let gone = false;
    // The page may already be open when the link is pasted into it.
    const look = () => { setComing(there()); if (there()) SHARED.load().then(({ fromResultHash }) => { if (!gone) setJob(fromResultHash(location.hash)); }, () => {}); };
    look();
    window.addEventListener("hashchange", look);
    return () => { gone = true; window.removeEventListener("hashchange", look); };
  }, []);
  const close = () => { setJob(null); setComing(false); if (there()) history.replaceState(null, "", location.pathname + location.search); };
  return [coming, job, close] as const;
}
