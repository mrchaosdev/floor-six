import { BASE } from "./address";

/** Where the page is published, and not the program at home or the page while it is being worked on. */
const isPublished = () => import.meta.env.PROD && "serviceWorker" in navigator && (location.protocol === "https:" || new URLSearchParams(location.search).has("worker"));

/** Keeps the page for when there is no connection. `onNewer` gets what starts the new version, once one has been fetched. */
export async function keepPage(onNewer: (start: () => void) => void) {
  if (!isPublished()) return;
  // Without one before, everything is as new as it can be.
  const first = !navigator.serviceWorker.controller;
  const found = await navigator.serviceWorker.register(`${BASE}worker.js`).catch(() => null);
  if (!found) return;
  let started = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (started) location.reload(); });
  const ready = (worker: ServiceWorker) => { if (!first) onNewer(() => { started = true; worker.postMessage("now"); }); };
  const watch = (worker: ServiceWorker | null) => worker?.addEventListener("statechange", () => { if (worker.state === "installed") ready(worker); });
  if (found.waiting) ready(found.waiting);
  watch(found.installing);
  found.addEventListener("updatefound", () => watch(found.installing));
  // Somebody may leave the page open for days.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void found.update().catch(() => {}); });
}
