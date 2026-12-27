import { useSyncExternalStore } from "react";

/** How much larger everything is drawn: 1 up to a usual full screen, and from there in step with the window. */
export const zoomFor = (width: number, height: number) => Math.max(1, Math.floor(Math.min(width / 1920, height / 900) * 50) / 50);

/** What a pixel of the desk measures on the screen. Places of the mouse and of boxes come in pixels of the screen. */
export const zoomNow = () => zoomFor(innerWidth, innerHeight);
const watch = (tell: () => void) => { window.addEventListener("resize", tell); return () => window.removeEventListener("resize", tell); };
export const useZoom = () => useSyncExternalStore(watch, zoomNow);
