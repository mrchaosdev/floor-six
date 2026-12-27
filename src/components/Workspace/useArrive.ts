import { useEffect, useRef } from "react";

/** When what you were on has gone, the keyboard goes on from the card that took its place. Nobody else is moved. */
export function useArrive<T extends HTMLElement>(here = true) {
  const place = useRef<T>(null);
  useEffect(() => { if (here && (!document.activeElement || document.activeElement === document.body)) place.current?.focus({ preventScroll: true }); }, [here]);
  return place;
}
