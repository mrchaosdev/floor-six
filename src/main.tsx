import { firstLook, loadLook } from "./content/looks";
import { painted } from "./lib/painted";
import "./styles/globals.css";

// A new version was put online while this one was open, so a page that is opened now can no longer be fetched: start again
// with the new version, once. Without a connection that would only make things worse.
// Whoever leaves breaks off what was still on its way too, and a reload would take them back to where they were.
let left = 0;
window.addEventListener("beforeunload", () => { left = Date.now(); });
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("f6-renewed")) || 0;
  if (!navigator.onLine || Date.now() - left < 10_000 || Date.now() - last < 60_000) return;
  event.preventDefault();
  sessionStorage.setItem("f6-renewed", String(Date.now()));
  location.reload();
});

// Only what is shown first is fetched first: the page and the look it opens with, side by side. The rest follows once it is drawn.
const developer = firstLook().id === "night";
// Two functions and not two halves of one question: the build makes one fetch out of those, and gets both.
const forDesk = () => {
  // On its way while the page starts. If it does not come, the page asks for it again.
  import("./components/DevDesk").catch(() => {});
  return import("./styles/dev.css");
};
const forOffice = () => import("./components/FloorSix/Rooms");
void Promise.all([import("./start"), loadLook(firstLook()), developer ? forDesk() : forOffice()])
  .then(async ([{ start }]) => { await start(!developer); return painted(); })
  // The desk of the developer needs none of the other pages, and memory is not there to be filled.
  .then(() => (developer ? null : import("./ahead").then(({ fetchRest }) => fetchRest(), () => { /* Only a head start. Whoever opens one of them fetches it then. */ })));
