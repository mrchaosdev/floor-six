import { firstLook, loadLook } from "./content/looks";
import { painted } from "./lib/painted";
import "./styles/globals.css";

// A new version was put online while this one was open, so a page that is opened now can no longer be fetched: start again
// with the new version, once. Without a connection that would only make things worse.
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("f6-renewed")) || 0;
  if (!navigator.onLine || Date.now() - last < 60_000) return;
  event.preventDefault();
  sessionStorage.setItem("f6-renewed", String(Date.now()));
  location.reload();
});

// Only what is shown first is fetched first: the page and the look it opens with, side by side. The rest follows once it is drawn.
const developer = firstLook().id === "night";
void Promise.all([import("./start"), loadLook(firstLook()), developer ? import("./styles/dev.css") : null])
  .then(([{ start }]) => { start(); return painted(); })
  // The desk of the developer needs none of the other pages, and memory is not there to be filled.
  .then(() => (developer ? null : import("./ahead").then(({ fetchRest }) => fetchRest())));
