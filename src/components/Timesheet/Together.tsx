import type { View } from "@/team/director";

/** How well they worked together, counted from the bars. */
export function Together({ view }: { view: View }) {
  const busy = view.bars.filter((bar) => bar.kind !== "wait" && bar.to !== null);
  const most = Math.max(0, ...busy.map((bar) => busy.filter((other) => other.from <= bar.from && other.to! > bar.from).length));
  const waited = view.bars.reduce((sum, bar) => sum + (bar.kind === "wait" && bar.to !== null ? bar.to - bar.from : 0), 0);
  const back = view.bars.filter((bar) => bar.kind === "fix").length;
  const values = [most, `${Math.round(waited)}s`, back];
  return (
    <dl className="mt-7 flex flex-wrap gap-x-12 gap-y-5">
      {view.look.ui.together.map((label, i) => <div className="together-sum" key={label}><dt>{label}</dt><dd className="f6-big text-6xl">{values[i]}</dd></div>)}
    </dl>
  );
}
