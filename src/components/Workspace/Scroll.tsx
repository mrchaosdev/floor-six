import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Keeps to the newest line, unless someone has scrolled up to read. */
export function Scroll({ mark, label, className, children }: { mark: unknown; label: string; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const stay = useRef(true);
  useEffect(() => { if (stay.current) box.current?.scrollTo({ top: box.current.scrollHeight }); }, [mark]);
  return (
    <div ref={box} role="log" aria-label={label} tabIndex={0} className={cn("scroll", "f6-log min-h-0 flex-1 overflow-y-auto", className)}
      onScroll={({ currentTarget: it }) => { stay.current = it.scrollHeight - it.scrollTop - it.clientHeight < 40; }}>{children}</div>
  );
}
