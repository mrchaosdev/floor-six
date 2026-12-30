import { useSyncExternalStore } from "react";
import { Check, CirclePause, Hand, LoaderCircle, Square, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { dayOf } from "@/dev/brag";
import { ago, money, useDesk } from "@/dev/desk";
import { callOf, faceOf, inkOf } from "@/dev/faces";
import { useSettings } from "@/dev/settings";
import { spentOn, waitsFor, type Book } from "@/dev/store";
import { Portrait } from "../Portrait";
import { DevPapers } from "../DevPapers";

type Group = "mine" | "going" | "done" | "failed";
const GROUPS: [Group, LucideIcon, string][] = [["mine", Hand, "text-[var(--sun)]"], ["going", LoaderCircle, "text-[var(--green)]"], ["done", Check, "text-[var(--green)]"], ["failed", TriangleAlert, "text-[var(--red)]"]];
const groupOf = (book: Book): Group => (waitsFor(book) ? "mine" : book.job.state === "failed" || book.job.state === "stopped" ? "failed" : book.job.state === "accepted" ? "done" : "going");

/** Every job of every project. What waits for you is on top. */
export function DevBoard() {
  const { store, book: here, words, lang, chooseJob, goTo } = useDesk();
  const { board: say } = words;
  const { fun } = useSettings();
  const { data } = useSyncExternalStore(store.subscribe, store.get);
  const all = [...data.jobs].reverse();
  if (!all.length) return <div className="dev-board-none grid h-full place-content-center justify-items-center gap-3 p-4"><p>{say.none}</p><button type="button" onClick={() => goTo("you")} className="key">{words.brief.title}</button></div>;
  return (
    <div className="dev-board grid h-full min-h-0 grid-cols-[minmax(17rem,2fr)_minmax(0,3fr)] max-lg:grid-cols-1 max-lg:grid-rows-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="dev-board-jobs min-h-0 overflow-auto border-r py-1 max-lg:border-r-0 max-lg:border-b">
        {today()}
        {GROUPS.map(([group, Icon, look]) => {
          const books = all.filter((book) => groupOf(book) === group);
          return books.length ? (
            <section key={group} aria-label={say.groups[group]} className="dev-board-group pb-2">
              <h3 className="flex items-center gap-1.5 px-3 py-1 text-[12px] font-semibold"><Icon size={12} aria-hidden className={look} />{say.groups[group]} <span className="font-normal text-[var(--dim)]">{books.length}</span></h3>
              <ul>{books.map((book) => one(book))}</ul>
            </section>
          ) : null;
        })}
      </div>
      <DevPapers />
    </div>
  );

  /** Who did what since midnight. Only there when somebody did something. */
  function today() {
    const days = dayOf(data.jobs, new Date().setHours(0, 0, 0, 0)).filter(({ passed, added, removed }) => fun || passed + added + removed), agents = data.jobs.flatMap(({ agents }) => agents);
    if (!days.length) return null;
    const most = !fun ? 0 : Math.max(...days.map(({ whipped }) => whipped));
    return (
      <section aria-label={say.day} className="dev-board-day mb-2 border-b px-3 pt-1 pb-3">
        <h3 title={fun ? say.dayNote : undefined} className="py-1 text-[12px] font-semibold">{say.day}</h3>
        <ul className="grid gap-1">
          {days.map(({ id, passed, added, removed, whipped }) => {
            const who = agents.findLast((agent) => agent.id === id) ?? { id, role: "coder" as const };
            return (
              <li key={id} className="grid grid-cols-[auto_minmax(3rem,1fr)_auto_auto_auto] items-center gap-2 text-[12px] whitespace-nowrap">
                <Portrait id={faceOf(who)} size={1} off={false} />
                <b className="truncate font-semibold" style={{ color: inkOf(who) }}>{callOf(id, agents)}</b>
                <span>{passed} {say.parts}</span>
                <span className="code text-[11px]"><span className="text-[var(--green)]">+{added}</span> <span className="text-[var(--red)]">−{removed}</span></span>
                {fun ? <span title={say.dayNote} className={cn("text-right", most > 0 && whipped === most && "bg-[var(--sun)] px-1 font-semibold text-[#14182f]")}>{say.whipped(whipped)}</span> : null}
              </li>
            );
          })}
        </ul>
        {most ? <p className="mt-1.5 text-[12px]">{say.most}: <b className="font-semibold text-[var(--sun)]">{days.filter(({ whipped }) => whipped === most).map(({ id }) => callOf(id, agents)).join(", ")}</b></p> : null}
      </section>
    );
  }

  function one(book: Book) {
    const { job, agents, files } = book;
    const project = data.projects.find(({ id }) => id === job.project);
    const tests = book.runs.filter(({ test }) => test).at(-1);
    const [added, removed] = Object.values(files).flatMap(({ files }) => files).reduce(([a, b], file) => [a + file.added, b + file.removed], [0, 0]);
    const Sign = job.state === "paused" ? CirclePause : job.state === "stopped" ? Square : null;
    return (
      <li key={job.id}>
        <button type="button" aria-current={book === here} onClick={() => chooseJob(job.id)} className={cn("grid w-full grid-cols-[minmax(0,1fr)] gap-0.5 border-l-2 py-1.5 pr-3 pl-2.5 text-left hover:bg-[var(--t5)]", book === here ? "border-[var(--sun)] bg-[var(--t5)]" : "border-transparent")}>
          <span className="truncate font-medium text-white" title={job.text}>{job.text}</span>
          <span className="flex items-center gap-2 text-[12px] whitespace-nowrap text-[var(--dim)]">
            <span className="flex items-center gap-1 text-[var(--t4)]">{Sign ? <Sign size={11} aria-hidden /> : null}{waitsFor(book) && !["approval", "ready"].includes(job.state) ? say.asks : words.you.states[job.state]}</span>
            <span className="truncate">{project?.name}</span>
            {added + removed ? <span className="code text-[11px]"><span className="text-[var(--green)]">+{added}</span> <span className="text-[var(--red)]">−{removed}</span></span> : null}
            {tests ? <span className={cn(tests.state === "passed" && "text-[var(--green)]", tests.state === "failed" && "text-[var(--red)]")}>test {words.output.states[tests.state]}</span> : null}
            <span className="ml-auto">{money(spentOn(book).usd, lang)}</span><span>{ago(job.created, lang)}</span>
          </span>
          {agents.length ? <span aria-hidden className="flex gap-0.5">{agents.map((agent) => <Portrait key={agent.id} id={faceOf(agent)} size={1} off={["waiting", "stopped", "paused"].includes(agent.state)} />)}</span> : null}
        </button>
      </li>
    );
  }
}
