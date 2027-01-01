import { useState, type ReactNode } from "react";
import { Check, CornerDownRight, GitCompare, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { clock, money, useDesk } from "@/dev/desk";
import { callOf, inkOf } from "@/dev/faces";
import type { Lines } from "@/dev/ansi";
import type { NewNote, Paper, Plan } from "@/dev/wire";
import { useLines } from "../DevOutput/DevOutput";
import { waves } from "../DevPlan/DevPlan";
import { MARK } from "../DevDiff/mark";
import { DevRecord } from "../DevRecord";
import { DevShot } from "../DevShot";

/** One paper in one version. Papers of an agent have a version each. */
type Sheet = { paper: Paper; version: number; agent: string | null; at: number };

/** What a job leaves behind: its plan, every step, the changes, the tests, pictures of its pages and the summary. Each can be answered with a note. */
export function DevPapers() {
  const desk = useDesk();
  const { book, words, lang, showDiff, openFile } = desk;
  const { papers: say, notes } = words;
  const [picked, setPicked] = useState<{ job: string; key: string } | null>(null);
  if (!book) return <p className="grid h-full place-items-center p-4 text-[var(--dim)]">{words.board.none}</p>;
  const keyOf = ({ paper, version, agent }: Sheet) => `${paper} ${agent ?? ""} ${version}`;
  const tests = book.runs.filter(({ test }) => test);
  const sheets: Sheet[] = [
    ...book.log.flatMap(({ body, at }): Sheet[] => (body.kind === "plan" ? [{ paper: "plan", version: body.plan.version, agent: null, at }] : [])),
    ...(Object.keys(book.steps).length ? [{ paper: "steps" as const, version: 1, agent: null, at: book.job.created }] : []),
    ...book.log.flatMap(({ body, at, agent }): Sheet[] => (body.kind === "files" ? [{ paper: "diff", version: body.version, agent, at }] : [])).sort((a, b) => (a.agent ?? "").localeCompare(b.agent ?? "") || a.version - b.version),
    ...book.shots.map(({ n, agent, at }): Sheet => ({ paper: "picture", version: n, agent, at })),
    ...(tests.length ? [{ paper: "tests" as const, version: tests.length, agent: null, at: tests.at(-1)!.at }] : []),
    ...book.log.flatMap(({ body, at }): Sheet[] => (body.kind === "summary" ? [{ paper: "summary", version: body.version, agent: null, at }] : [])),
  ];
  const ready = book.summary && sheets.find(({ paper }) => paper === "summary");
  const sheet = (picked?.job === book.job.id && sheets.find((one) => keyOf(one) === picked.key)) || ready || sheets.findLast(({ paper }) => paper === "plan") || sheets[0];
  const name = (id: string | null) => { const agent = book.agents.find((one) => one.id === id); return <b className="font-semibold" style={{ color: agent ? inkOf(agent) : undefined }}>{callOf(id ?? "", book.agents)}</b>; };
  // Only the ones there are more of are worth a number.
  const many = ({ paper, agent }: Sheet) => (paper === "picture" || paper === "plan" || paper === "diff" || paper === "summary") && sheets.filter((one) => one.paper === paper && one.agent === agent).length > 1;
  const shotOf = ({ version }: Sheet) => book.shots.find(({ n }) => n === version);
  const about = (one: Sheet) => ({ paper }: NewNote) => paper === one.paper;
  const onIt = (one: Sheet) => book.notes.filter(({ note }) => about(one)(note) && (one.paper !== "diff" || note.agent === one.agent) && (!many(one) || note.version === one.version));
  const answers = (one: Sheet) => one.paper === "picture" ? [] : book.notes.filter(({ note, reply }) => reply?.changed && about(one)(note) && (one.paper !== "diff" || note.agent === one.agent) && reply.version === one.version && note.version < one.version);

  return (
    <div className="dev-papers grid h-full min-h-0 grid-cols-[minmax(9.5rem,13rem)_minmax(0,1fr)] max-sm:grid-cols-1 max-sm:grid-rows-[auto_minmax(0,1fr)]">
      <div className="dev-papers-side flex min-h-0 flex-col border-r max-sm:border-r-0">
      <DevRecord book={book} />
      <nav aria-label={say.title} className="dev-papers-list min-h-0 flex-1 overflow-auto border-t py-1 max-sm:flex max-sm:border-b">
        {sheets.map((one) => {
          const count = onIt(one).length;
          return <button key={keyOf(one)} type="button" aria-current={one === sheet} onClick={() => setPicked({ job: book.job.id, key: keyOf(one) })} className={cn("flex w-full items-baseline gap-1.5 px-3 py-1 text-left whitespace-nowrap hover:bg-[var(--t5)] max-sm:w-auto", one === sheet && "bg-[var(--t5)] text-white")}><span>{notes.papers[one.paper]}</span>{one.agent ? name(one.agent) : null}{many(one) ? <span className="truncate text-[12px] text-[var(--dim)]">{one.paper === "picture" ? shotOf(one)?.page : words.plan.version(one.version)}</span> : null}{count ? <span className="ml-auto text-[12px] text-[var(--sun)]" title={say.count(count)}>{count}</span> : null}</button>;
        })}
      </nav>
      </div>
      {sheet ? (
        <div className="dev-papers-sheet flex min-h-0 min-w-0 flex-col">
          <div className="dev-papers-body min-h-0 flex-1 overflow-auto px-4 py-3">
            <h3 className="mb-2 flex items-baseline gap-2 text-[14px] font-semibold text-white">{notes.papers[sheet.paper]}{sheet.agent ? name(sheet.agent) : null}{many(sheet) && sheet.paper !== "picture" ? <span className="font-normal text-[var(--dim)]">{words.plan.version(sheet.version)}</span> : null}<time className="code ml-auto text-[11px] font-normal text-[var(--dim)]">{clock(sheet.at)}</time></h3>
            {answers(sheet).map(({ id, note, reply }) => <p key={id} className="mb-2 border-l-2 border-[var(--green)] bg-[var(--t1)] px-2 py-1"><span className="text-[var(--dim)]">{say.answers}</span> “{note.text}” {reply!.text}</p>)}
            {body(sheet)}
            <ul className="mt-3 grid gap-2 empty:hidden">{onIt(sheet).map(({ id, note, reply }) => <li key={id} className="border-l-2 border-[var(--sun)] pl-2"><p>{name(note.agent)} {note.text}</p><p className="flex gap-1.5 text-[12px] text-[var(--dim)]"><CornerDownRight size={12} aria-hidden className="mt-0.5 shrink-0" />{reply ? `${reply.changed ? `${notes.done}, ${words.plan.version(reply.version)}` : notes.kept}. ${reply.text}` : notes.waiting}</p></li>)}</ul>
          </div>
          <Say key={keyOf(sheet)} sheet={sheet} />
        </div>
      ) : <p className="p-4 text-[var(--dim)]">{words.you.states[book.job.state]}</p>}
    </div>
  );

  function body(one: Sheet): ReactNode {
    if (!book) return null;
    if (one.paper === "plan") {
      const plan = book.log.map(({ body }) => (body.kind === "plan" && body.plan.version === one.version ? body.plan : null)).findLast(Boolean) as Plan | undefined;
      return plan ? <><p className="mb-2">{plan.why}</p><ol className="grid gap-2">{waves(plan.parts).flatMap((wave, n) => wave.map((part) => <li key={part.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] gap-x-2"><span className="code text-[var(--dim)]">{n + 1}</span><span><b className="font-semibold text-white">{part.title}</b> {part.brief}<br /><span className="text-[12px] text-[var(--dim)]">{words.plan.done}: {part.done}{part.files.length ? <> · <span className="code text-[11.5px]">{part.files.join(", ")}</span></> : null}</span></span><span>{name(part.agent)}{part.estimate === null ? null : <span className="text-[12px] text-[var(--dim)]"> {money(part.estimate, lang)}</span>}</span></li>))}</ol></> : null;
    }
    if (one.paper === "steps") return (
      <div className="dev-papers-steps grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-x-6 gap-y-3">{book.agents.filter(({ id }) => book.steps[id]).map(({ id }) => (
        <div key={id} className="dev-papers-one min-w-0"><p>{name(id)}</p><ol>{book.steps[id].map(({ n, tool, title, state, detail }) => <li key={n} title={detail ?? undefined} className="flex items-baseline gap-2"><span className="code w-4 shrink-0 text-right text-[11px] text-[var(--dim)]">{n}</span><span className="shrink-0">{words.log.tools[tool] ?? tool}</span><span className={cn("truncate", state === "failed" && "text-[var(--red)]")}>{title}</span></li>)}</ol></div>
      ))}</div>
    );
    if (one.paper === "diff") {
      const files = book.log.map(({ body, agent }) => (body.kind === "files" && body.version === one.version && agent === one.agent ? body.files : null)).findLast(Boolean) ?? [];
      const last = book.files[one.agent ?? ""]?.version === one.version;
      return <><ul>{files.map(({ path, mark, added, removed }) => <li key={path}><button type="button" onClick={() => (last ? showDiff(one.agent, { path }) : openFile(path))} className="flex w-full items-center gap-2 py-0.5 text-left hover:text-white"><span className={cn("w-3 text-[12px] font-bold", MARK[mark][1])}>{MARK[mark][0]}</span><span className="code min-w-0 flex-1 truncate text-[12px]">{path}</span><span className="code text-[11px]"><span className="text-[var(--green)]">+{added}</span> <span className="text-[var(--red)]">−{removed}</span></span></button></li>)}</ul>{last ? <button type="button" onClick={() => showDiff(one.agent)} className="soft mt-3"><GitCompare size={13} aria-hidden />{words.you.readyOpen}</button> : <p className="mt-2 text-[12px] text-[var(--dim)]">{say.older}</p>}</>;
    }
    if (one.paper === "picture") { const shot = shotOf(one); return shot ? <DevShot shot={shot} /> : null; }
    if (one.paper === "tests") return <ul className="grid gap-3">{[...tests].reverse().map((run) => <li key={run.id}><p className="flex items-center gap-2">{run.state === "failed" ? <X size={13} className="text-[var(--red)]" aria-label={words.output.states.failed} /> : <Check size={13} className={run.state === "passed" ? "text-[var(--green)]" : "text-[var(--dim)]"} aria-label={words.output.states[run.state]} />}{name(run.agent)}<span className="code min-w-0 flex-1 truncate text-[12px] text-white">{run.command}</span><time className="code text-[11px] text-[var(--dim)]">{clock(run.at)}</time></p><Tail id={run.id} text={run.text} /></li>)}</ul>;
    return <p className="max-w-[70ch] text-[14px] leading-relaxed">{book.summary?.text}</p>;
  }
}

/** The end of what a test printed. */
function Tail({ id, text }: { id: string; text: string }) {
  const lines: Lines = useLines(id, text);
  const from = Math.max(0, lines.count - 12);
  return <pre className="code mt-1 ml-5 overflow-auto bg-[var(--t1)] px-3 py-1.5 text-[11.5px]">{Array.from({ length: lines.count - from }, (_, i) => <div key={from + i} className="dev-papers-line">{lines.pieces(from + i).map(({ text, color, bold }, n) => <span key={n} style={{ color, fontWeight: bold ? 700 : undefined }}>{text}</span>)}{"\n"}</div>)}</pre>;
}

/** A note on the paper as a whole. It waits with the others until you send them. */
function Say({ sheet }: { sheet: Sheet }) {
  const { book, words, pinned, setPinned } = useDesk();
  const { notes: say } = words;
  const [text, setText] = useState("");
  // A picture is about one page, and the agent has to know which.
  const page = sheet.paper === "picture" ? book?.shots.find(({ n }) => n === sheet.version)?.page.split(/[?#]/)[0] ?? null : null;
  const over = !book || ["accepted", "stopped", "failed"].includes(book.job.state);
  // A paper without one writer goes to who leads.
  const agent = sheet.agent ?? (sheet.paper === "tests" ? book?.agents.find(({ role }) => role === "checker") : null)?.id ?? book?.agents.find(({ role }) => role === "lead")?.id ?? book?.agents[0]?.id;
  if (over || !agent) return null;
  const mine = pinned.filter((note) => note.paper === sheet.paper && note.path === page && (!page || note.version === sheet.version) && (!sheet.agent || note.agent === sheet.agent));
  return (
    <form onSubmit={(event) => { event.preventDefault(); if (!text.trim()) return; setPinned((old) => [...old, { agent, paper: sheet.paper, version: sheet.version, path: page, line: null, quote: null, text: text.trim() }]); setText(""); }} className="dev-papers-say flex flex-none flex-wrap items-center gap-1.5 border-t p-2">
      {mine.map((note, n) => <p key={n} className="w-full truncate px-1 text-[12px] text-[#ffe3a1]">{note.text} <span className="text-[var(--dim)]">{say.unsent}</span></p>)}
      <input value={text} onChange={(event) => setText(event.target.value)} aria-label={say.text} placeholder={say.on(say.papers[sheet.paper], callOf(agent, book!.agents))} className="field min-w-0 flex-1" />
      <button type="submit" disabled={!text.trim()} className="soft">{say.pin}</button>
    </form>
  );
}
