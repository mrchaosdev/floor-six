import { later } from "../../lib/later";

/** The prepared answers. Only a job needs them, so they come after the page. */
export const PREPARED = later(async () => ({ ...(await import("../script")), ...(await import("../revise")), ...(await import("../library/ask")), ...(await import("../library/match")), samples: (await import("../samples")).SAMPLES }));
