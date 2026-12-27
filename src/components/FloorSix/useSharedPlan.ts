import { useEffect, useState } from "react";
import type { OwnPlan } from "@/team/own";
import { fromHash } from "@/team/share";

/** The plan in the address, until it has been dealt with. */
export function useSharedPlan() {
  const [shared, setShared] = useState<OwnPlan | "broken" | null>(() => fromHash(location.hash));
  useEffect(() => {
    // The page may already be open when the link is pasted into it.
    const look = () => { const found = fromHash(location.hash); if (found) setShared(found); };
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, []);
  const done = () => { setShared(null); if (fromHash(location.hash)) history.replaceState(null, "", location.pathname + location.search); };
  return [shared, done] as const;
}
