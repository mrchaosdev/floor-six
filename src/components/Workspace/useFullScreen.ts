import { useCallback, useEffect, useState } from "react";

/** The work section over the whole window, and over the whole screen where the browser allows it. */
export function useFullScreen() {
  const [full, setFull] = useState(false);
  const leave = useCallback(() => {
    setFull(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);
  const toggle = () => {
    if (full) return leave();
    setFull(true);
    // Some phones have no such thing. Covering the window still works there.
    document.documentElement.requestFullscreen?.().catch(() => {});
  };
  useEffect(() => {
    if (!full) return;
    // The browser leaves by itself on Escape, without telling the page about the key.
    const changed = () => { if (!document.fullscreenElement) setFull(false); };
    // An open paper takes Escape first.
    const key = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector("dialog[open]")) leave(); };
    document.addEventListener("fullscreenchange", changed);
    window.addEventListener("keydown", key);
    window.addEventListener("hashchange", leave);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      window.removeEventListener("keydown", key);
      window.removeEventListener("hashchange", leave);
    };
  }, [full, leave]);
  return [full, toggle, leave] as const;
}
