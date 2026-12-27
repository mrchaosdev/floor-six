import { useSyncExternalStore } from "react";

const wide = "(min-width: 64rem)";
const listen = (change: () => void) => {
  const query = matchMedia(wide);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

/** Two columns or one. The order of things in the page differs, so that Tab follows the eye on both. */
export const useWide = () => useSyncExternalStore(listen, () => matchMedia(wide).matches, () => true);
