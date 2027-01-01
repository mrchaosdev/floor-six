import { inkOn, isColor, type Draft, type Output, type Picture } from "@/team/outputs";
import { PIXELS, Pixels } from "./Pixels";
import { words, items } from "./read";
import { Links } from "./Links";
import { Text, Within } from "./Text";
import { Title } from "./Title";
import { Chart } from "./Chart";
import { Tick, isTodo, useTicks } from "../Todo";
import { MiniPage } from "./MiniPage";

/** Shows any output, finished or half written. The final one brings its parts along. */
export function Sheet({ output, parts = [], review = "Check these yourself" }: { output: Output | Draft; review?: string; parts?: { file: string; output: Output }[] }) {
  const it = output as Draft;
  const ticks = useTicks();
  if (it.type === "poster") {
    const color = isColor(it.background) ? it.background : "#f2b33d";
    const picture = words(it.picture) as Picture;
    const headline = words(it.headline);
    return (
      <div className="sheet-poster flex min-h-full flex-col p-[7cqw] transition-colors duration-500" style={{ background: color, color: inkOn(color) }}>
        <p className="f6-big leading-[.92] [overflow-wrap:anywhere]" style={{ fontSize: headline.length > 34 ? "11cqw" : headline.length > 18 ? "14cqw" : "19cqw" }}><Text at={["headline"]}>{headline}</Text></p>
        <div className="sheet-poster-picture my-auto py-[5cqw]">{Object.hasOwn(PIXELS, picture) ? <Pixels picture={picture as Exclude<Picture, "none">} /> : null}</div>
        <div className="sheet-poster-lines font-semibold" style={{ fontSize: "max(17px, 6.6cqw)", lineHeight: 1.2 }}>{items<string>(it.lines).map((line, i) => <p key={i}><Text at={["lines", i]}>{line}</Text></p>)}</div>
      </div>
    );
  }
  return (
    <div className="sheet p-4">
      {it.type === "page" ? <MiniPage page={it} /> : <Title><Text at={["title"]}>{words(it.title)}</Text></Title>}
      {it.type === "text" ? words(it.body).split(/\n{2,}/).map((part, i) => <p key={i} className="mt-2.5"><Text at={["body"]} para={i}>{part}</Text></p>) : null}
      {it.type === "final" ? (
        <>
          {words(it.summary).split(/\n{2,}/).map((part, i) => <p key={i} className="mt-2.5"><Text at={["summary"]} para={i}>{part}</Text></p>)}
          {items<string>(it.review).length ? <div className="sheet-review mt-3 bg-[#ffe7a3] p-3"><p className="font-semibold">{review}</p>{ticks ? <ul className="mt-1">{items<string>(it.review).map((line, i) => <li key={i}><Tick on={ticks.has(line)} onTick={() => ticks.tick(line)}><Links>{line}</Links></Tick></li>)}</ul> : <ul className="mt-1 list-disc pl-5">{items<string>(it.review).map((line, i) => <li key={i}><Links>{line}</Links></li>)}</ul>}</div> : null}
          {parts.map((part, i) => <section key={part.file} aria-label={part.file} className="sheet-part -mx-4 mt-4 border-t-[3px] border-[#26283a]"><p className="px-4 pt-3 font-semibold">{part.file}</p><Within at={["parts", i, "output"]}><Sheet output={part.output} /></Within></section>)}
        </>
      ) : null}
      {it.type === "table" ? (
        <div className="sheet-table mt-2.5 overflow-x-auto">
        <table className="w-full tabular-nums">
          <thead><tr>{items<string>(it.columns).map((name, i) => <th key={i} scope="col" className="border-b-2 border-[#26283a] py-1 pr-2 text-left font-semibold last:pr-0"><Text at={["columns", i]}>{name}</Text></th>)}</tr></thead>
          <tbody>{items<string[]>(it.rows).map((row, i) => {
            const line = `${words(it.title)}: ${items<string>(row).slice(0, 2).join(", ")}`;
            const todo = ticks && isTodo(items<string>(it.columns)) ? ticks : null;
            const done = todo?.has(line);
            return <tr key={i} className={done ? "line-through opacity-70" : undefined}>{items<string>(row).map((cell, x) => <td key={x} className="border-b border-[#26283a]/20 py-1.5 pr-2 align-top leading-tight last:pr-0">{todo && !x ? <label className="-my-1.5 flex cursor-pointer items-start gap-2 py-1.5"><input type="checkbox" checked={done} onChange={() => todo.tick(line)} className="mt-[.08em] size-[1.1em] shrink-0 cursor-pointer accent-[#26283a]" /><span><Links>{String(cell ?? "")}</Links></span></label> : <Text at={["rows", i, x]}>{String(cell ?? "")}</Text>}</td>)}</tr>;
          })}</tbody>
        </table>
        </div>
      ) : null}
      {it.type === "chart" ? <Chart labels={items<string>(it.labels)} series={items(it.series)} /> : null}
      {it.type === "floor" ? (
        <div className="sheet-layout mt-3 border-[3px] border-[#26283a] p-2.5">
          <div className="sheet-layout-rooms mb-3 grid grid-cols-2 gap-2">{items<string>(it.rooms).map((name, i) => <span key={i} className="grid h-14 place-items-center border-2 border-[#26283a] bg-[#e9e7f1] text-center text-[.9em] leading-tight">{name}</span>)}</div>
          <div className="sheet-layout-desks grid grid-cols-8 gap-1.5">{Array.from({ length: Math.min(80, Number(it.desks) || 0) }, (_, i) => <i key={i} className="aspect-square bg-[#c98a4b]" />)}</div>
          <p className="mt-2 font-semibold">{Number(it.desks) || 0} desks</p>
        </div>
      ) : null}
      {words(it.note) ? <p className="mt-2.5 leading-snug"><Text at={["note"]}>{words(it.note)}</Text></p> : null}
    </div>
  );
}
