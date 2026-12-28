import { DESK, PAST } from "./components/Workspace/desk";
import { LOOKS, OFFICE_VI, loadLook } from "./content/looks";
import { PREPARED } from "./team/director";

type Connection = { saveData?: boolean };
const calm = (then: () => void) => (typeof requestIdleCallback === "function" ? requestIdleCallback(then, { timeout: 3000 }) : setTimeout(then, 300));

/** What the first job needs: the desks, and the prepared answers. */
export const forWork = () => [DESK.load, PREPARED.load, () => import("./team/library")];
/** The other looks and languages. */
export const forLooks = () => [...Object.values(LOOKS), OFFICE_VI].map((look) => () => loadLook(look));
const forPages = () => [() => import("./scene/office"), () => import("./scene/farm"), PAST.load, () => import("./components/Help"), () => import("./components/Lessons"), () => import("./components/PlanYourOwn"), () => import("./components/PlanCard"), () => import("./components/Staff"), () => import("./components/JobPage"), () => import("./components/Connect")];

/**
 * Once the page is there, the rest follows while nobody is waiting: first what a job needs, then the other looks and pages.
 * After that a lost connection does not matter. Whoever saves data only gets what they open.
 */
export function fetchRest() {
  const saving = (navigator as Navigator & { connection?: Connection }).connection?.saveData;
  const rest = [forWork(), ...(saving ? [] : [forLooks(), forPages()])];
  const next = () => {
    const group = rest.shift();
    if (group) calm(() => void Promise.allSettled(group.map((get) => get())).then(next));
  };
  next();
}
