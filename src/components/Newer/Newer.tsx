import { useEffect, useState } from "react";
import { keepPage } from "@/lib/worker";
import type { Lang } from "@/team/jobs";

/** Says that a newer page has arrived. It never starts by itself: somebody may be in the middle of a job. */
export function Newer({ lang }: { lang: Lang }) {
  const [start, setStart] = useState<(() => void) | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => { void keepPage((go) => setStart(() => go)); }, []);
  if (!start || gone) return null;
  const [said, now, later] = lang === "vi" ? ["Có bản mới của trang này.", "Dùng bản mới", "Để sau"] : ["There is a newer version of this page.", "Use it", "Later"];
  return (
    <div role="status" className="newer fixed right-4 bottom-4 left-4 z-50 flex flex-wrap items-center gap-x-4 gap-y-2 border-[3px] border-[var(--ink)] bg-[var(--hot2)] px-4 py-3 font-semibold text-[var(--on-hot)] sm:left-auto">
      <span>{said}</span>
      <button type="button" onClick={start} className="min-h-11 border-2 border-current px-4 hover:bg-[var(--ink)] hover:text-white">{now}</button>
      <button type="button" onClick={() => setGone(true)} className="min-h-11 underline decoration-2 underline-offset-4 hover:no-underline">{later}</button>
    </div>
  );
}
