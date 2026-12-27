import { useEffect, useState } from "react";

/** Code that is fetched after the page is there. `now` is what has arrived, so nobody waits for it twice. */
export type Later<T> = { readonly now: T | null; load: () => Promise<T> };
export function later<T>(fetch: () => Promise<T>): Later<T> {
  let here: T | null = null;
  let coming: Promise<T> | null = null;
  return {
    get now() { return here; },
    // Without a connection it fails, and the next one who asks tries again.
    load: () => (coming ??= fetch().then((it) => (here = it), (error) => { coming = null; throw error; })),
  };
}

/** The same for a component: null until it has arrived. */
export function useLater<T>(it: Later<T>, wanted: boolean): T | null {
  const [, setCount] = useState(0);
  const missing = wanted && !it.now;
  useEffect(() => {
    if (!missing) return;
    let gone = false;
    const get = () => { it.load().then(() => { if (!gone) setCount((n) => n + 1); }, () => {}); };
    get();
    window.addEventListener("online", get);
    return () => { gone = true; window.removeEventListener("online", get); };
  }, [it, missing]);
  return it.now;
}
