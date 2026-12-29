import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ListChecks, LoaderCircle, Play, Square, Text, TriangleAlert, UserRound, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, useRows, type Desk } from "@/dev/desk";
import { inkOf } from "@/dev/faces";
import { Lines, type Piece } from "@/dev/ansi";
import { placesIn } from "@/dev/places";
import { testsIn } from "@/dev/tests";
import type { RunState } from "@/dev/wire";
import { DevHint } from "../DevHint";
import { DevTests } from "../DevTests";

const SIGN: Record<RunState, [LucideIcon, string]> = { running: [LoaderCircle, "text-[var(--sun)] animate-[dev-turn_1.6s_linear_infinite] motion-reduce:animate-none"], passed: [Check, "text-[var(--green)]"], failed: [X, "text-[var(--red)]"], stopped: [Square, "text-[var(--dim)]"] };
const TALL = 19;
const MINE = "mine";

/** The output of a run, cut into lines. What was read already is not read again. */
export function useLines(id: string | undefined, text: string): Lines {
  const old = useRef<{ id?: string; text: string; lines: Lines } | null>(null);
  return useMemo(() => {
    const before = old.current?.id === id ? old.current : null;
    if (before?.text === text) return before!.lines;
    const lines = Lines.of(text, before?.lines ?? null, before?.text ?? "");
    old.current = { id, text, lines };
    return lines;
  }, [id, text]);
}

/** What the agents ran and what came out of it, as it comes. */
export function DevOutput({ head }: { head: ReactNode }) {
  const { book, words, openNamed, project, runTests } = useDesk();
  const { output: say } = words;
  const [picked, setPicked] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const down = useRef(true);
  const runs = book?.runs ?? [];
  const run = runs.find(({ id }) => id === picked) ?? runs.at(-1);
  const text = run?.text ?? "";
  const lines = useLines(run && `${book!.job.id} ${run.id}`, text);
  /** The tests that the person ran, and not somebody in the team. */
  const mine = !run || picked === MINE;
  /** A run that is over is a list of tests, when it was one. Reading what the program wrote is for whoever wants to. */
  const [raw, setRaw] = useState(false);
  const listed = useMemo(() => { const tests = mine || !run || run.state === "running" ? [] : testsIn(text.slice(-400_000)); return tests.length ? { at: run!.at, tests } : null; }, [mine, run?.id, run?.state, text]);
  const list = raw ? null : listed;
  const only = bad && lines.bad.length > 0;
  const count = only ? lines.bad.length : lines.count;
  const { from, to } = useRows(box, count, TALL);
  // It stays at the end, unless you went up to read.
  useEffect(() => { const host = box.current; if (host && down.current) host.scrollTop = host.scrollHeight; }, [text, only, raw]);
  useEffect(() => { down.current = true; }, [run?.id, mine, raw]);
  const shown = Array.from({ length: to - from }, (_, i) => (only ? lines.bad[from + i] : from + i));
  return (
    <section aria-label={say.title} className="dev-output flex h-full min-h-0 flex-col">
      <div className="dev-output-head head">{head}<DevHint about="tests" words={words} />{project.test ? <button type="button" onClick={() => { setPicked(MINE); runTests(); }} title={say.run(project.test)} aria-label={say.run(project.test)} className="soft code min-h-[22px] py-0 text-[12px]"><Play size={11} aria-hidden />{project.test}</button> : null}{listed ? <button type="button" onClick={() => setRaw(!raw)} title={raw ? say.list : say.raw} aria-label={raw ? say.list : say.raw} className="icon">{raw ? <ListChecks size={14} /> : <Text size={14} />}</button> : null}{!mine && !list && lines.bad.length ? <button type="button" aria-pressed={bad} onClick={() => setBad(!bad)} title={bad ? say.everything : say.bad} className={cn("flex h-[22px] items-center gap-1 px-2 font-medium", bad ? "bg-[var(--red)] text-[#14182f]" : "text-[var(--red)] hover:bg-[var(--t5)]")}><TriangleAlert size={12} aria-hidden />{lines.bad.length}<span className="sr-only"> {bad ? say.everything : say.bad}</span></button> : null}</div>
      {!run ? <DevTests /> : (
        <div className="dev-output-body flex min-h-0 flex-1">
          <ul className="w-[38%] max-w-64 flex-none overflow-auto border-r pb-1">
            <li><button type="button" aria-current={mine} onClick={() => setPicked(MINE)} className={cn("flex w-full items-center gap-1.5 py-0.5 pr-2 pl-3 text-left hover:bg-[var(--t5)]", mine && "bg-[var(--t5)] text-white")}><UserRound size={12} aria-hidden className="shrink-0 text-[var(--dim)]" /><b className="shrink-0 font-medium text-white">{say.mine}</b><span className="code truncate text-[11.5px]">{project.test}</span></button></li>
            {[...runs].reverse().map((one) => {
              const [Sign, look] = SIGN[one.state];
              const agent = book?.agents.find(({ id }) => id === one.agent);
              return <li key={one.id}><button type="button" aria-current={!mine && one.id === run.id} title={one.command} onClick={() => setPicked(one.id === runs.at(-1)?.id ? null : one.id)} className={cn("flex w-full items-center gap-1.5 py-0.5 pr-2 pl-3 text-left hover:bg-[var(--t5)]", !mine && one.id === run.id && "bg-[var(--t5)] text-white")}><Sign size={12} aria-hidden className={cn("shrink-0", look)} /><span className="sr-only">{say.states[one.state]}</span><b className="shrink-0 font-medium" style={{ color: inkOf(agent) }}>{agent?.name}</b><span className="code truncate text-[11.5px]">{one.command}</span></button></li>;
            })}
          </ul>
          {mine || list ? <div className="dev-output-mine flex min-w-0 flex-1 flex-col pt-1"><DevTests of={mine ? undefined : list ?? undefined} /></div> : <div ref={box} tabIndex={0} role="region" aria-label={run.command} onScroll={(event) => { const host = event.currentTarget; down.current = host.scrollTop + host.clientHeight > host.scrollHeight - 24; }} className="dev-output-lines code relative min-w-0 flex-1 overflow-auto bg-[var(--t1)] text-[12px]">
            <div className="dev-output-space relative" style={{ height: count * TALL + 8, minWidth: `${Math.min(lines.long, 5000) + 2}ch` }}>
              {shown.map((n, i) => <Row key={n} line={lines.lines[n]} pieces={lines.pieces(n)} top={(from + i) * TALL + 4} onOpen={openNamed} />)}
            </div>
          </div>}
        </div>
      )}
    </section>
  );
}

const Row = memo(function Row({ pieces, top, onOpen }: { line: string; pieces: Piece[]; top: number; onOpen: Desk["openNamed"] }) {
  return <p className="absolute left-3 whitespace-pre" style={{ top, lineHeight: `${TALL}px` }}>{pieces.map(({ text, color, back, bold, faint, under }, n) => <span key={n} style={{ color, background: back, fontWeight: bold ? 700 : undefined, opacity: faint ? 0.7 : undefined, textDecoration: under ? "underline" : undefined }}>{linked(text, onOpen)}</span>)}</p>;
}, (a, b) => a.line === b.line && a.top === b.top);

/** File names can be pressed. */
function linked(text: string, open: Desk["openNamed"]): ReactNode {
  const found = placesIn(text);
  if (!found.length) return text;
  let at = 0;
  return [...found.flatMap(({ from, to, path, place }) => { const before = text.slice(at, from); at = to; return [before, <button key={from} type="button" onClick={() => open(path, place)} className="min-h-0! underline decoration-dotted underline-offset-2 hover:text-white">{text.slice(from, to)}</button>]; }), text.slice(at)];
}
