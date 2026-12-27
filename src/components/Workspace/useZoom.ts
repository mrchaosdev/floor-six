import { useLayoutEffect, useState, type RefObject } from "react";

/** The size the layout was drawn for. */
const [WIDTH, HEIGHT] = [1400, 760];

/** On a bigger frame everything grows together, rather than leaving half of it empty. Quarter steps keep the pixels of the room even. */
export function useZoom(frame: RefObject<HTMLElement | null>, on: boolean) {
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const host = frame.current;
    if (!host || !on) return setZoom(1);
    const measure = () => setZoom(Math.min(3, Math.max(1, Math.floor(Math.min(host.clientWidth / WIDTH, host.clientHeight / HEIGHT) * 4) / 4)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(host);
    return () => watch.disconnect();
  }, [frame, on]);
  return zoom;
}
