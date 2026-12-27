import { useState } from "react";
import { cn } from "@/lib/cn";
import { inkOn, isColor, type Draft, type Output, type Picture } from "./outputs";

/** Drawn on a grid, like the people. One letter is one square. */
const PIXELS: Record<Exclude<Picture, "none">, string[]> = {
  bun: ["....######....", "..##oooooo##..", ".#oolooloolo#.", "#ooloolooloo#o", "#oooooooooooo#", "#oooooooooooo#", ".#dddddddddd#.", "..##########.."],
  house: ["......##......", "....##oo##....", "..##oooooo##..", "##oooooooooo##", ".#llllllllll#.", ".#ll##ll##ll#.", ".#ll##ll##ll#.", ".#####ll#####."],
  heart: ["..###....###..", ".#ooo#..#ooo#.", "#olooo##ooooo#", "#oooooooooood#", ".#oooooooood#.", "..##ooooodd#..", "....##od##....", "......##......"],
  star: ["......##......", ".....#oo#.....", "######oo######", ".#oooloooood#.", "...#oooood#...", "..#ooo##ood#..", ".#oo##..##od#.", ".###......###."],
  cup: ["..#.#..#......", "...#.#..#.....", "..#########...", "..#llllll###..", "..#oooooo#.#..", "..#oooooo###..", "..#dddddd#....", "...######....."],
  note: [".....#######..", ".....#ooooo#..", ".....#######..", ".....#.....#..", ".....#.....#..", "..####..####..", ".#ood#.#ood#..", "..###...###..."],
};
function Pixels({ picture }: { picture: Exclude<Picture, "none"> }) {
  const tone: Record<string, string> = { "#": "#3a2417", o: "#e0893a", l: "#fbe3b4", d: "#b3571f" };
  return (
    <svg viewBox="0 0 14 8" shapeRendering="crispEdges" aria-hidden className="w-full">
      {PIXELS[picture].flatMap((row, y) => [...row].map((c, x) => (tone[c] ? <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={tone[c]} /> : null)))}
    </svg>
  );
}

const LINES = ["#c2571a", "#3f4fb8", "#1f8a4c"];
const words = (value: unknown) => (typeof value === "string" ? value : "");
const items = <T,>(value: unknown) => (Array.isArray(value) ? (value as T[]) : []);
const Title = ({ children }: { children: string }) => <h4 className="f6-big text-[1.45em] leading-[1.05]">{children}</h4>;

function Chart({ labels, series }: { labels: string[]; series: { name?: string; values?: number[] }[] }) {
  const lines = series.slice(0, 3).map(({ name, values }) => ({ name: words(name), values: items<number>(values).filter((n) => Number.isFinite(n)) }));
  const top = Math.max(1, ...lines.flatMap((line) => line.values)) * 1.08;
  const low = Math.min(0, ...lines.flatMap((line) => line.values));
  const last = Math.max(1, labels.length - 1, ...lines.map((line) => line.values.length - 1));
  const y = (n: number) => 100 - ((n - low) / (top - low)) * 100;
  return (
    <figure className="relative mt-3">
      <figcaption className="flex flex-wrap gap-x-4">{lines.map((line, i) => <span key={i} className="flex items-center gap-1.5"><i className="h-1 w-4" style={{ background: LINES[i] }} />{line.name}</span>)}</figcaption>
      <div className="relative mt-2 h-[9em] border-b-2 border-[#26283a]">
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
      <div className="mt-1 flex justify-between text-[.9em]">{labels.map((label, i) => <span key={i}>{label}</span>)}</div>
      <table className="sr-only"><tbody>{lines.map((line, i) => <tr key={i}><th scope="row">{line.name}</th>{line.values.map((n, x) => <td key={x}>{labels[x]}: {n}</td>)}</tr>)}</tbody></table>
    </figure>
  );
}

/** A page you can really use: pick things, see the total, press the button. */
function MiniPage({ page }: { page: Draft }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);
  const goods = items<{ name?: string; price?: number }>(page.items);
  const total = goods.reduce((sum, item, i) => sum + (picked[i] ?? 0) * (Number(item.price) || 0), 0);
  const some = Object.values(picked).some(Boolean);
  const color = isColor(page.color) ? page.color : "#3f4fb8";
  const add = (i: number, by: number) => { setDone(false); setPicked({ ...picked, [i]: Math.max(0, (picked[i] ?? 0) + by) }); };
  return (
    <>
      <Title>{words(page.title)}</Title>
      <p className="mt-1.5">{words(page.intro)}</p>
      <ul className="mt-2.5">
        {goods.map((item, i) => (
          <li key={i} className="flex items-center gap-2 border-t border-[#26283a]/25 py-1.5">
            <span className="mr-auto min-w-0">{item.name}{item.price ? <span className="block text-[.9em] text-[#4c4f66]">${item.price}</span> : null}</span>
            {picked[i] ? <><button type="button" aria-label={`One ${item.name} less`} onClick={() => add(i, -1)} className="grid size-8 place-items-center border-2 border-[#26283a] leading-none font-semibold hover:bg-[#26283a] hover:text-white">-</button><span className="w-4 text-center tabular-nums">{picked[i]}</span></> : null}
            <button type="button" aria-label={`Add one ${item.name ?? ""}`} onClick={() => add(i, 1)} className="grid size-8 place-items-center border-2 border-[#26283a] leading-none font-semibold hover:bg-[#26283a] hover:text-white">+</button>
          </li>
        ))}
      </ul>
      {words(page.button) ? <button type="button" disabled={!some} onClick={() => setDone(true)} className="mt-2 w-full px-3 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60" style={{ background: color, color: inkOn(color) }}>{words(page.button)}{total ? `, $${total}` : ""}</button> : null}
      <p role="status" className="mt-1.5 min-h-[1.4em] text-[.95em]">{done ? "It works. Nothing was really sent." : ""}</p>
    </>
  );
}

/** Shows any output, finished or half written. The final one brings its parts along. */
export function Sheet({ output, parts = [], review = "Check these yourself" }: { output: Output | Draft; review?: string; parts?: { file: string; output: Output }[] }) {
  const it = output as Draft;
  if (it.type === "poster") {
    const color = isColor(it.background) ? it.background : "#f2b33d";
    const picture = words(it.picture) as Picture;
    const headline = words(it.headline);
    return (
      <div className="flex min-h-full flex-col p-[7cqw] transition-colors duration-500" style={{ background: color, color: inkOn(color) }}>
        <p className="f6-big leading-[.92] [overflow-wrap:anywhere]" style={{ fontSize: headline.length > 34 ? "11cqw" : headline.length > 18 ? "14cqw" : "19cqw" }}>{headline}</p>
        <div className="my-auto py-[5cqw]">{picture in PIXELS ? <Pixels picture={picture as Exclude<Picture, "none">} /> : null}</div>
        <div className="font-semibold" style={{ fontSize: "max(17px, 6.6cqw)", lineHeight: 1.2 }}>{items<string>(it.lines).map((line, i) => <p key={i}>{line}</p>)}</div>
      </div>
    );
  }
  return (
    <div className="p-4">
      {it.type === "page" ? <MiniPage page={it} /> : <Title>{words(it.title)}</Title>}
      {it.type === "text" ? words(it.body).split(/\n{2,}/).map((part, i) => <p key={i} className="mt-2.5">{part}</p>) : null}
      {it.type === "final" ? (
        <>
          {words(it.summary).split(/\n{2,}/).map((part, i) => <p key={i} className="mt-2.5">{part}</p>)}
          {items<string>(it.review).length ? <div className="mt-3 bg-[#ffe7a3] p-3"><p className="font-semibold">{review}</p><ul className="mt-1 list-disc pl-5">{items<string>(it.review).map((line, i) => <li key={i}>{line}</li>)}</ul></div> : null}
          {parts.map((part) => <section key={part.file} aria-label={part.file} className="-mx-4 mt-4 border-t-[3px] border-[#26283a]"><p className="px-4 pt-3 font-semibold">{part.file}</p><Sheet output={part.output} /></section>)}
        </>
      ) : null}
      {it.type === "table" ? (
        <table className="mt-2.5 w-full tabular-nums">
          <thead><tr>{items<string>(it.columns).map((name, i) => <th key={i} scope="col" className="border-b-2 border-[#26283a] py-1 pr-2 text-left font-semibold last:pr-0">{name}</th>)}</tr></thead>
          <tbody>{items<string[]>(it.rows).map((row, i) => <tr key={i}>{items<string>(row).map((cell, x) => <td key={x} className="border-b border-[#26283a]/20 py-1.5 pr-2 align-top leading-tight last:pr-0">{cell}</td>)}</tr>)}</tbody>
        </table>
      ) : null}
      {it.type === "chart" ? <Chart labels={items<string>(it.labels)} series={items(it.series)} /> : null}
      {it.type === "floor" ? (
        <div className="mt-3 border-[3px] border-[#26283a] p-2.5">
          <div className="mb-3 grid grid-cols-2 gap-2">{items<string>(it.rooms).map((name, i) => <span key={i} className="grid h-14 place-items-center border-2 border-[#26283a] bg-[#e9e7f1] text-center text-[.9em] leading-tight">{name}</span>)}</div>
          <div className="grid grid-cols-8 gap-1.5">{Array.from({ length: Math.min(80, Number(it.desks) || 0) }, (_, i) => <i key={i} className="aspect-square bg-[#c98a4b]" />)}</div>
          <p className="mt-2 font-semibold">{Number(it.desks) || 0} desks</p>
        </div>
      ) : null}
      {words(it.note) ? <p className="mt-2.5 leading-snug">{words(it.note)}</p> : null}
    </div>
  );
}
