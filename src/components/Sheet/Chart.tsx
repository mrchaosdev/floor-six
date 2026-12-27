import { cn } from "@/lib/cn";
import { words, items } from "./read";

const LINES = ["#c2571a", "#3f4fb8", "#1f8a4c"];

export function Chart({ labels, series }: { labels: string[]; series: { name?: string; values?: number[] }[] }) {
  const lines = series.slice(0, 3).map(({ name, values }) => ({ name: words(name), values: items<number>(values).filter((n) => Number.isFinite(n)) }));
  const top = Math.max(1, ...lines.flatMap((line) => line.values)) * 1.08;
  const low = Math.min(0, ...lines.flatMap((line) => line.values));
  const last = Math.max(1, labels.length - 1, ...lines.map((line) => line.values.length - 1));
  const y = (n: number) => 100 - ((n - low) / (top - low)) * 100;
  return (
    <figure className="relative mt-3">
      <figcaption className="flex flex-wrap gap-x-4">{lines.map((line, i) => <span key={i} className="flex items-center gap-1.5"><i className="h-1 w-4" style={{ background: LINES[i] }} />{line.name}</span>)}</figcaption>
      <div className="chart-lines relative mt-2 h-[9em] border-b-2 border-[#26283a]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full overflow-visible">
          {lines.map((line, i) => <polyline key={i} points={line.values.map((n, x) => `${(x / last) * 100},${y(n)}`).join(" ")} fill="none" stroke={LINES[i]} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />)}
        </svg>
        {lines.map((line, i) => line.values.map((n, x) => (
          <span key={`${i}-${x}`} title={`${line.name}, ${labels[x] ?? ""}: ${n}`} className="group absolute grid size-6 -translate-1/2 place-items-center" style={{ left: `${(x / last) * 100}%`, top: `${y(n)}%` }}>
            <i className="size-2 transition-transform group-hover:scale-150" style={{ background: LINES[i] }} />
            {x === 0 || x === line.values.length - 1 ? <b className={cn("absolute bottom-full text-[.85em] leading-none font-semibold", x ? "right-1" : "left-1")}>{n}</b> : null}
          </span>
        )))}
      </div>
      <div className="chart-labels mt-1 flex justify-between text-[.9em]">{labels.map((label, i) => <span key={i}>{label}</span>)}</div>
      <table className="sr-only"><tbody>{lines.map((line, i) => <tr key={i}><th scope="row">{line.name}</th>{line.values.map((n, x) => <td key={x}>{labels[x]}: {n}</td>)}</tr>)}</tbody></table>
    </figure>
  );
}
