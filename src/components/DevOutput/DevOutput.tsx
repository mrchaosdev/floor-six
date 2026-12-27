import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, LoaderCircle, Square, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, useRows } from "@/dev/desk";
import { inkOf } from "@/dev/faces";
import { piecesOf } from "@/dev/ansi";
import { placesIn } from "@/dev/places";
import type { RunState } from "@/dev/wire";

const SIGN: Record<RunState, [LucideIcon, string]> = { running: [LoaderCircle, "text-[var(--sun)] animate-[dev-turn_1.6s_linear_infinite] motion-reduce:animate-none"], passed: [Check, "text-[var(--green)]"], failed: [X, "text-[var(--red)]"], stopped: [Square, "text-[var(--dim)]"] };
const TALL = 19;

/** What the agents ran and what came out of it, as it comes. */
export function DevOutput({ head }: { head: ReactNode }) {
  const { book, words, openNamed } = useDesk();
  const { output: say } = words;
  const [picked, setPicked] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const down = useRef(true);
  const runs = book?.runs ?? [];
  const run = runs.find(({ id }) => id === picked) ?? runs.at(-1);
  const lines = useMemo(() => (run?.text ?? "").replace(/\n$/, "").split("\n").map((line) => line.replace(/^.*\r(?!$)/, "").replace(/\r$/, "")), [run?.text]);
  const { from, to } = useRows(box, lines.length, TALL);
  const long = useMemo(() => lines.reduce((most, line) => Math.max(most, line.length), 0), [lines]);
  // It stays at the end, unless you went up to read.
  useEffect(() => { const host = box.current; if (host && down.current) host.scrollTop = host.scrollHeight; }, [lines]);
  useEffect(() => { down.current = true; }, [run?.id]);
  return (
    <section aria-label={say.title} className="dev-output flex h-full min-h-0 flex-col">
      <div className="dev-output-head head">{head}</div>
      {!run ? <p className="px-3 text-[var(--dim)]">{say.none}</p> : (
        <div className="dev-output-body flex min-h-0 flex-1">
          <ul className="w-[42%] max-w-64 flex-none overflow-auto border-r pb-1">
            {[...runs].reverse().map((one) => {
              const [Sign, look] = SIGN[one.state];
              const agent = book?.agents.find(({ id }) => id === one.agent);
              return <li key={one.id}><button type="button" aria-current={one.id === run.id} title={one.command} onClick={() => setPicked(one.id === runs.at(-1)?.id ? null : one.id)} className={cn("flex w-full items-center gap-1.5 py-0.5 pr-2 pl-3 text-left hover:bg-[var(--t5)]", one.id === run.id && "bg-[var(--t5)] text-white")}><Sign size={12} aria-hidden className={cn("shrink-0", look)} /><span className="sr-only">{say.states[one.state]}</span><b className="shrink-0 font-medium" style={{ color: inkOf(agent) }}>{agent?.name}</b><span className="code truncate text-[11.5px]">{one.command}</span></button></li>;
            })}
          </ul>
          <div ref={box} tabIndex={0} role="region" aria-label={run.command} onScroll={(event) => { const host = event.currentTarget; down.current = host.scrollTop + host.clientHeight > host.scrollHeight - 24; }} className="dev-output-lines code relative min-w-0 flex-1 overflow-auto bg-[var(--t1)] text-[12px]">
            <div className="dev-output-space relative" style={{ height: lines.length * TALL + 8, minWidth: `${long + 2}ch` }}>
              {lines.slice(from, to).map((line, i) => (
                <p key={from + i} className="absolute left-3 whitespace-pre" style={{ top: (from + i) * TALL + 4, lineHeight: `${TALL}px` }}>
                  {piecesOf(line).map(({ text, color, bold }, n) => <span key={n} style={{ color, fontWeight: bold ? 700 : undefined }}>{linked(text, openNamed)}</span>)}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** File names can be pressed. */
function linked(text: string, open: (name: string, place?: { line: number; column?: number }) => void): ReactNode {
  const found = placesIn(text);
  if (!found.length) return text;
  let at = 0;
  return [...found.flatMap(({ from, to, path, place }) => { const before = text.slice(at, from); at = to; return [before, <button key={from} type="button" onClick={() => open(path, place)} className="min-h-0! underline decoration-dotted underline-offset-2 hover:text-white">{text.slice(from, to)}</button>]; }), text.slice(at)];
}
