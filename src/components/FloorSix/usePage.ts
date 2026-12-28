import { useCallback, useEffect, useState } from "react";
import { addressOfPlace, pageOfPart, placeAt, type Place } from "@/content/pages";
import { BASE } from "@/lib/address";

/** The page in the address. A link to a part of the old long page is put right first. */
function read(): Place {
  const here = placeAt(location.pathname, BASE);
  const page = pageOfPart(location.hash) ?? here ?? "work";
  if (page !== here) {
    const part = page === "learn" ? location.hash : pageOfPart(location.hash) ? "" : location.hash;
    history.replaceState(history.state, "", addressOfPlace(page, BASE) + location.search + part);
  }
  return page;
}

/** What the address points at, or the top. Without gliding there: it is another page. */
function land(y = 0) {
  const part = location.hash && !location.hash.includes("=") ? document.getElementById(location.hash.slice(1)) : null;
  if (part && !y) part.scrollIntoView({ behavior: "instant" });
  else window.scrollTo({ top: y, behavior: "instant" });
}

/** Which page is open. Links to our own pages change it without loading anything, so a job on the floor goes on. */
export function usePage() {
  const [page, setPage] = useState(read);
  /** Counts the moves. `y` is where a page was left, for the back button. */
  const [move, setMove] = useState({ count: 0, y: 0 });

  const go = useCallback((next: Place, hash = "") => {
    // Where you were, for when you come back.
    history.replaceState({ y: window.scrollY }, "");
    history.pushState(null, "", addressOfPlace(next, BASE) + location.search + hash);
    setPage(next);
    setMove(({ count }) => ({ count: count + 1, y: 0 }));
  }, []);

  useEffect(() => {
    let last = page;
    const back = (event: PopStateEvent) => {
      const next = read();
      // A step inside the same page is the browser's own business.
      if (next === last) return;
      last = next;
      setPage(next);
      setMove(({ count }) => ({ count: count + 1, y: (event.state as { y?: number } | null)?.y ?? 0 }));
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target || link.origin !== location.origin) return;
      const next = placeAt(link.pathname, BASE);
      if (!next) return;
      event.preventDefault();
      go(next, link.hash);
    };
    window.addEventListener("popstate", back);
    document.addEventListener("click", click);
    return () => { window.removeEventListener("popstate", back); document.removeEventListener("click", click); };
  }, [page, go]);

  useEffect(() => {
    if (!move.count) { if (location.hash) land(); return; }
    land(move.y);
    // A screen reader starts at the title of the page it was taken to.
    [...document.querySelectorAll<HTMLElement>("h1")].find((title) => title.offsetParent)?.focus({ preventScroll: true });
  }, [move]);

  return [page, go] as const;
}
