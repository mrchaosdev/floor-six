import { useEffect, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
/** Whoever asked their computer for less movement gets less here too. */
export function useStill(): boolean {
  const [still, setStill] = useState(() => matchMedia(QUERY).matches);
  useEffect(() => {
    const media = matchMedia(QUERY);
    const look = () => setStill(media.matches);
    media.addEventListener("change", look);
    return () => media.removeEventListener("change", look);
  }, []);
  return still;
}
