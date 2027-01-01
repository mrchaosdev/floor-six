import { useEffect, useState } from "react";
import { Camera, Check, CheckCheck, ClipboardList, Film, GitCommitHorizontal, GitCompare, GitMerge, LayoutDashboard, Settings, Plus, TriangleAlert, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { money, useDesk, useOnce, whyOf } from "@/dev/desk";
import { callOf, inkOf } from "@/dev/faces";
import { fixOfTrouble } from "@/dev/fix";
import { useSettings } from "@/dev/settings";
import { lineFor } from "@/dev/stage";
import { isOver, openAsks } from "@/dev/store";
import type { Diff, GitStatus } from "@/dev/wire";
import { DevAllow } from "../DevAllow";
import { DevAway } from "../DevAway";
import { DevBrief } from "../DevBrief";
import { DevNote } from "../DevNote";
import { DevPhoto } from "../DevPhoto";
import { approvePlan } from "../DevPlan/approve";
import { DevShot } from "../DevShot";
import { DevSteps } from "../DevSteps";

const CARD = "border bg-[var(--t1)] p-3";

/** Everything that waits for the person, the most pressing first. */
export function DevYou() {
  const desk = useDesk();
  const { book, words, lang, draft, link, tell, open, openFile, showDiff, project, committed, left, message, setMessage, goTo } = desk;
  const { you: say } = words;
  const [busy, once] = useOnce();
  const plan = draft ?? book?.plan;
  const asks = book ? openAsks(book) : [];
  const over = !book || isOver(book);
  const called = (id: string | null) => callOf(id ?? "", book?.agents);
  const call = (what: string, body?: unknown) => once(async () => { try { await link.call("POST", `/jobs/${book!.job.id}/${what}`, body); } catch (error) { tell(error); } });
  /** Everything, or all but the files that were left out in the list of changes. */
  const take = () => once(async () => {
    try {
      const { job } = book!, all = left.size ? (await link.call<Diff>("GET", `/jobs/${job.id}/diff`)).files.map(({ path }) => path).filter((path) => !left.has(path)) : null;
      if (all && !all.length) return showDiff(null);
      await link.call("POST", `/jobs/${job.id}/accept`, { files: all });
    } catch (error) { tell(error); }
  });
  /** The files of this job are ticked and the words are there. What is left is to press the button. */
  const commit = () => once(async () => {
    try {
      const at = `/projects/${project.id}/git`, wrote = new Set(Object.values(book!.files).flatMap(({ files }) => files.map(({ path }) => path)));
      const paths = (await link.call<GitStatus>("POST", `${at}/status`)).files.filter(({ path }) => wrote.has(path)).map(({ path }) => path);
      if (paths.length) await link.call("POST", `${at}/stage`, { paths });
      if (!message.trim()) setMessage(lineFor(book!.job.text));
      goTo("git");
    } catch (error) { tell(error); }
  });
  /** With a result that waits, the box for another job only comes when somebody wants it. */
  const [other, setOther] = useState(false);
  const [photo, setPhoto] = useState(false);
  const { fun } = useSettings();
  useEffect(() => setOther(false), [book?.job.id, book?.job.state]);
  // A part that came back is news until its writer has handed in something newer.
  const back = over ? [] : book.reviews.filter(({ part, passed, round }) => !passed && !book.reviews.some((one) => one.part === part && one.round > round));
  const clashes = book?.merges.filter(({ state }) => state === "conflict") ?? [];
  const usd = plan?.parts.every(({ estimate }) => estimate !== null) ? plan.parts.reduce((sum, { estimate }) => sum + (estimate ?? 0), 0) : null;
  const state = book?.job.state;

  return (
    <section aria-label={say.title} className="dev-you flex min-h-0 flex-1 flex-col">
      <div className="dev-you-head head"><h2 className="mr-auto">{say.title}</h2><button type="button" onClick={() => open("board")} title={words.board.title} aria-label={words.board.title} className="icon lg:hidden"><LayoutDashboard size={16} /></button><button type="button" onClick={() => open("settings")} title={words.settings.title} aria-label={words.settings.title} className="icon lg:hidden"><Settings size={16} /></button></div>
      {book || project.team ? <DevSteps /> : null}
      <div className="dev-you-list flex min-h-0 flex-1 flex-col overflow-auto">
        <div aria-live="polite" className="dev-you-cards grid content-start gap-2 px-3 empty:hidden">
          {asks.map((asked) => <DevAllow key={asked.id} asked={asked} />)}
          {book?.troubles.map((one) => { const fix = one.retryIn ? null : fixOfTrouble(one, over); return <div key={one.agent ?? ""} className={cn("dev-you-trouble", CARD, "border-[var(--red)]")}><h3 className="flex items-center gap-2 font-semibold text-[var(--red)]"><TriangleAlert size={14} aria-hidden />{one.agent ? say.trouble(called(one.agent)) : say.states.failed}</h3><p className="mt-1 text-white">{whyOf(words, one)[0]}</p><p>{whyOf(words, one)[1]}</p>{one.retryIn ? <p className="mt-1 text-[var(--dim)]">{say.retry(Math.ceil(one.retryIn / 1000))}</p> : null}{fix ? <button type="button" onClick={() => desk.fix(fix)} className="soft mt-2">{words.fixes[fix]}</button> : null}</div>; })}
          {state === "approval" && plan ? (
            <div className={cn("dev-you-plan", CARD, "border-[var(--sun)]")}>
              <h3 className="flex items-center gap-2 font-semibold text-white"><ClipboardList size={14} aria-hidden className="text-[var(--sun)]" />{say.planTitle}</h3>
              <p className="mt-1">{say.planText(plan.parts.length, usd === null ? null : money(usd, lang))}</p>
              {draft ? <p className="mt-1 text-[var(--sun)]">{words.plan.changed}</p> : null}
              <ol className="mt-2 grid gap-0.5">{plan.parts.map((part) => <li key={part.id} className="flex gap-2"><span className="flex-1 truncate text-white">{part.title}</span><span style={{ color: inkOf({ id: part.agent, role: "coder" }) }}>{called(part.agent)}</span></li>)}</ol>
              <div className="dev-you-plan-keys mt-3 flex flex-wrap gap-2 *:flex-auto *:whitespace-nowrap"><button type="button" onClick={() => open("plan")} className="soft">{say.planOpen}</button><button type="button" disabled={!plan.parts.length} onClick={() => void approvePlan(desk)} className="key"><Check size={14} aria-hidden />{say.approve}</button></div>
            </div>
          ) : null}
          {clashes.flatMap(({ conflicts }) => conflicts).map(({ path, agents }) => <div key={path} className={cn("dev-you-clash", CARD, "border-[var(--red)]")}><p className="flex gap-2"><GitMerge size={14} aria-hidden className="mt-0.5 shrink-0 text-[var(--red)]" />{say.conflict(path, agents.map(called))}</p></div>)}
          {back.map(({ part, notes, round }) => (
            <div key={`${part}${round}`} className={cn("dev-you-back", CARD)}>
              <h3 className="flex items-center gap-2 font-semibold text-white"><Undo2 size={14} aria-hidden className="text-[var(--red)]" />{say.sentBack(book!.plan?.parts.find(({ id }) => id === part)?.title ?? part)}</h3>
              {notes.map((note) => <p key={note.text} className="mt-1">{note.path ? <button type="button" onClick={() => showDiff(book!.plan?.parts.find(({ id }) => id === part)?.agent ?? null)} className="code min-h-0! text-[12px] text-[var(--blue)] underline">{note.path}{note.line ? `:${note.line}` : ""}</button> : null} {note.text}</p>)}
            </div>
          ))}
          {book?.summary && (state === "ready" || state === "accepted") ? (
            <div className={cn("dev-you-ready", CARD, state === "ready" && "border-[var(--sun)]")}>
              <h3 className="flex items-center gap-2 font-semibold text-white"><CheckCheck size={14} aria-hidden className="text-[var(--green)]" />{state === "ready" ? say.ready : say.accepted}</h3>
              <p title={state === "accepted" ? book.summary.text : undefined} className={cn("mt-1", state === "accepted" && "line-clamp-2 [@media(max-height:760px)]:lg:hidden")}>{book.summary.text}</p>
              {state === "ready" && book.shots.length ? <DevShot shot={book.shots.findLast(({ troubles }) => !troubles) ?? book.shots.at(-1)!} onOpen={() => open("papers")} /> : null}
              <div className="dev-you-ready-keys mt-3 flex flex-wrap gap-2 *:flex-auto *:whitespace-nowrap">
                <button type="button" onClick={() => showDiff(null)} className="soft"><GitCompare size={13} aria-hidden />{say.readyOpen}</button>
                {state === "ready" ? <button type="button" disabled={busy} onClick={() => void take()} className="key px-1"><Check size={14} aria-hidden />{left.size ? say.acceptBut(left.size) : say.accept}</button> : <button type="button" disabled={busy} onClick={() => void call("undo")} className="soft"><Undo2 size={13} aria-hidden />{say.undo}</button>}
                {state === "accepted" && project.git?.dirty && !committed ? <button type="button" disabled={busy} onClick={() => void commit()} className="key"><GitCommitHorizontal size={14} aria-hidden />{say.commit}</button> : null}
                <button type="button" onClick={() => open("film")} className="soft"><Film size={13} aria-hidden />{words.film.open}</button>
                {fun ? <button type="button" onClick={() => setPhoto(true)} className="soft"><Camera size={13} aria-hidden />{words.photo.open}</button> : null}
              </div>
              {photo ? <DevPhoto book={book} onClose={() => setPhoto(false)} /> : null}
            </div>
          ) : null}
        </div>
        {over ? (project.team ? <DevBrief again={Boolean(book)} /> : <DevAway />) : null}
        {book && !over && state !== "approval" && state !== "ready" ? <div className={cn("dev-you-job px-3 pb-3", (asks.length || back.length || clashes.length || book.troubles.length) && "pt-3")}><p className="text-white">{book.job.text}</p><Parts openFile={openFile} /></div> : null}
        {over ? null : <DevNote />}
        {/* Whoever does not want the result leaves it and goes on with something else. */}
        {state === "ready" ? <div className="dev-you-next border-t">{other ? <DevBrief again /> : <button type="button" onClick={() => setOther(true)} className="flex w-full items-center gap-1.5 px-3 py-2 text-left hover:text-white"><Plus size={13} aria-hidden />{words.brief.other}</button>}</div> : null}
      </div>
    </section>
  );
}

/** How far each part of the plan is. */
function Parts({ openFile }: { openFile: (path: string) => void }) {
  const { book, words } = useDesk();
  if (!book?.plan) return null;
  const stage = (id: string) => {
    if (book.merges.some(({ part, state }) => part === id && state === "clean")) return 4;
    if (book.reviews.some(({ part, passed }) => part === id && passed)) return 3;
    const agent = book.agents.find((one) => one.part === id);
    return !agent || (agent.state === "waiting" && !book.files[agent.id]) ? 0 : agent.state === "done" ? 2 : 1;
  };
  return (
    <ul className="mt-2 grid gap-1.5">
      {book.plan.parts.map((part) => {
        const at = stage(part.id);
        const agent = book.agents.find((one) => one.part === part.id);
        return <li key={part.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2"><button type="button" disabled={!part.files.length} onClick={() => openFile(part.files[0])} title={part.files.join(", ")} className="min-h-0! truncate text-left enabled:hover:text-white">{part.title}</button><span className="text-[12px] text-[var(--dim)]">{agent ? words.agents.states[agent.state] : ""}</span><span aria-hidden className="col-span-2 grid grid-cols-4 gap-0.5">{[0, 1, 2, 3].map((n) => <i key={n} className={cn("h-1", n < at ? "bg-[var(--green)]" : "bg-[var(--t5)]")} />)}</span></li>;
      })}
    </ul>
  );
}
