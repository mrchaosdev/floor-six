import { addressOf, type PageId } from "@/content/pages";

/** The folder this site is served from: / on your own computer, /floor-six/ on GitHub Pages. */
export const BASE = import.meta.env.BASE_URL;
/** For an ordinary link to one of our pages. */
export const to = (page: PageId) => addressOf(page, BASE);
