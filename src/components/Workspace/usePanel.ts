import { useCallback, useEffect, useRef } from "react";
import type { Director } from "@/team/director";

const SCROLLING = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "];

/** On a narrow screen the panel may be out of view. Goes there when asked, and by itself when a job you started is done, unless you have scrolled off since. */
export function usePanel(director: Director, wide: boolean, done: boolean) {
  const wandered = useRef(false);
  const go = useCallback(() => {
    if (!wide) requestAnimationFrame(() => document.getElementById("papers")?.scrollIntoView({ behavior: director.still ? "auto" : "smooth" }));
  }, [director, wide]);
  useEffect(() => {
    const press = () => { wandered.current = false; };
    const move = () => { wandered.current = true; };
    const key = (event: KeyboardEvent) => { if (SCROLLING.includes(event.key) && !(event.target instanceof HTMLInputElement)) move(); };
    window.addEventListener("click", press, true);
    window.addEventListener("wheel", move, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("click", press, true);
      window.removeEventListener("wheel", move);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("keydown", key);
    };
  }, []);
  // The demo that plays by itself never moves the page under somebody who is reading it.
  const was = useRef(done);
  useEffect(() => {
    const ended = done && !was.current;
    was.current = done;
    if (ended && !director.auto && !wandered.current) go();
  }, [done, director, go]);
  return go;
}
