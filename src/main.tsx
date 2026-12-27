import { firstLook, loadLook } from "./content/looks";
import { painted } from "./lib/painted";
import "./styles/globals.css";

// Only what is shown first is fetched first: the page and the look it opens with, side by side. The rest follows once it is drawn.
const developer = new URLSearchParams(location.search).get("dev") === "1";
void Promise.all([import("./start"), loadLook(firstLook()), developer ? import("./styles/dev.css") : null])
  .then(([{ start }]) => { start(); return painted(); })
  .then(() => import("./ahead"))
  .then(({ fetchRest }) => fetchRest());
