import { useEffect, useState } from "react";
import type { OwnPlan } from "@/team/own";

/** Whoever comes without a plan in the address does not need the code that reads one. */
const fetchPlan = async () => (location.hash.startsWith("#plan=") ? (await import("@/team/share")).fromHash(location.hash) : null);

/** The plan in the address, until it has been dealt with. */
export function useSharedPlan() {
  const [shared, setShared] = useState<OwnPlan | "broken" | null>(null);
  useEffect(() => {
    let gone = false;
    // The page may already be open when the link is pasted into it.
    const look = () => void fetchPlan().then((found) => { if (found && !gone) setShared(found); }, () => {});
    look();
    window.addEventListener("hashchange", look);
    return () => { gone = true; window.removeEventListener("hashchange", look); };
  }, []);
  const done = () => { setShared(null); if (location.hash.startsWith("#plan=")) history.replaceState(null, "", location.pathname + location.search); };
  return [shared, done] as const;
}
