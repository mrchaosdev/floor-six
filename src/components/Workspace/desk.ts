import { loadLesson } from "@/content/lesson";
import { later } from "@/lib/later";
import { painted } from "@/lib/painted";

/** Everything that is only there once a job is on. It comes right after the page, before anyone has typed a line. */
export const DESK = later(async () => { const [desks] = await Promise.all([import("./atWork"), loadLesson("en"), loadLesson("vi")]); return desks; });

/** The jobs you did, for whoever has any. */
export const PAST = later(() => import("../History"));
/** A job of every kind, for whoever looks by what they need. */
export const EXAMPLES = later(() => painted().then(() => import("./signs")));
/** Reads a link that holds a result, and shows it. */
export const SHARED = later(() => import("../SharedResult"));
/** The guide for the first visit. */
export const WELCOME = later(() => painted().then(() => import("../Welcome")));
/** What the hard words mean. Until it is here they are ordinary words. */
export const WORDS = later(() => painted().then(() => import("../Word")));
