import { useEffect, useState } from "react";
import type { ClassPlan } from "@/content/class";
import { officeIn } from "@/content/looks";
import type { Director } from "@/team/director";

const KEPT = "floor-six:class";
const here = () => location.hash.startsWith("#class=");

/** What a teacher put in the link. It stays while the tab is open, so a pupil can do the job and come back. The page speaks the language of the class, until somebody picks another one. */
export function useClass(director: Director) {
  const [plan, setPlan] = useState<ClassPlan | "broken" | null>(null);
  useEffect(() => {
    let gone = false;
    const look = () => {
      const fresh = here();
      let hash = location.hash;
      if (!fresh) { try { hash = sessionStorage.getItem(KEPT) ?? ""; } catch { hash = ""; } }
      if (!hash) return;
      void import("@/team/shareClass").then(({ fromClassHash }) => {
        const found = fromClassHash(hash);
        if (gone || !found) return;
        setPlan(found);
        if (!fresh) return;
        if (found !== "broken") try { sessionStorage.setItem(KEPT, hash); } catch { /* private window */ }
        if (found !== "broken" && found.lang !== director.look.lang) void director.setLook(officeIn(found.lang));
      }, () => {});
    };
    look();
    window.addEventListener("hashchange", look);
    return () => { gone = true; window.removeEventListener("hashchange", look); };
  }, [director]);
  const close = () => { setPlan(null); try { sessionStorage.removeItem(KEPT); } catch { /* private window */ } if (here()) history.replaceState(history.state, "", location.pathname + location.search); };
  return [plan, close] as const;
}
