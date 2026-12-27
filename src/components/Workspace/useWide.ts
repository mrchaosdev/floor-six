import { useSyncExternalStore } from "react";

const wide = "(min-width: 64rem)";
const listen = (change: () => void) => {
  const query = matchMedia(wide);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

/** Paper is narrow. That is no reason to build the page anew while it is being printed. */
let seen = true;
const look = () => (matchMedia("print").matches ? seen : (seen = matchMedia(wide).matches));

/** Two columns or one. The order of things in the page differs, so that Tab follows the eye on both. */
export const useWide = () => useSyncExternalStore(listen, look, () => true);
