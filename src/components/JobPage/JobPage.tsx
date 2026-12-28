import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Rocket } from "lucide-react";
import { examples } from "@/content/examples";
import { jobPlace, type JobPlace } from "@/content/job-addresses";
import { aboutJob, jobWords } from "@/content/job-pages";
import { workspace } from "@/content/workspace";
import { to } from "@/lib/address";
import type { View } from "@/team/director";
import type { Scripted } from "@/team/jobs";
import { fromLibrary } from "@/team/library";
import { kindOfAsk, type LibraryKind } from "@/team/library/match";
import { person } from "@/team/staff";
import { Portrait } from "../Portrait";
import { Origin, Sheet } from "../Sheet";
import { KINDS } from "../Workspace/Ask";
import { MORE } from "../Workspace/signs";

/** The sheet that says the most on its own: a table with the fewest gaps left for you. */
function telling(tasks: Scripted[]) {
  const gaps = (task: Scripted) => JSON.stringify(task.output).split("…").length;
  const tables = tasks.filter(({ output }) => output.type === "table");
  return [...(tables.length ? tables : tasks)].sort((a, b) => gaps(a) - gaps(b))[0];
}

function JobLinks({ kinds, lang }: { kinds: LibraryKind[]; lang: JobPlace["lang"] }) {
  return (
    <ul className="grid gap-2.5">
      {kinds.map((kind) => {
        const Sign = KINDS[kind] ?? MORE[kind] ?? Rocket;
        return <li key={kind}><a href={to(jobPlace(kind, lang))} className="flex min-h-14 items-center gap-3 border-[3px] border-[var(--ink)] bg-white px-3.5 py-1.5 leading-tight font-semibold hover:bg-[var(--soft)]"><Sign aria-hidden size={24} className="shrink-0" />{aboutJob(jobPlace(kind, lang)).title}<ArrowRight aria-hidden size={20} className="ml-auto shrink-0" /></a></li>;
      })}
    </ul>
  );
}

/** One ready-made job with an address of its own: what it is, who does what, and the button that starts it. Without a kind it is the list of all of them. */
export function JobPage({ place, view, busy, onRun }: { place: JobPlace; view: View; /** A job of yours is on the floor. */ busy: boolean; onRun: (ask: string) => void }) {
  const { kind, lang } = place;
  const about = aboutJob(place);
  useEffect(() => { document.title = about.tab; }, [about.tab]);
  const heading = <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{about.title}</h1>;
  if (kind) return <Job key={`${kind}${lang}`} kind={kind} place={place} view={view} busy={busy} onRun={onRun} heading={heading} />;
  const { groups } = workspace(view.look);
  return (
    <section className="job-page px-5 py-6 sm:px-8 lg:py-8">
      {heading}
      <p className="mt-2 max-w-[80ch]">{about.about}</p>
      <div className="job-page-groups mt-6 grid gap-x-6 gap-y-8 md:grid-cols-2 min-[90rem]:grid-cols-5">
        {examples(lang).map((group, i) => (
          <section key={groups[i]} aria-label={groups[i]} className="job-page-group">
            <h2 className="f6-big mb-3 text-[2rem]">{groups[i]}</h2>
            <JobLinks kinds={group.map(([it]) => it)} lang={lang} />
          </section>
        ))}
      </div>
    </section>
  );
}

function Job({ kind, place, view, busy, onRun, heading }: { kind: LibraryKind; place: JobPlace; view: View; busy: boolean; onRun: (ask: string) => void; heading: ReactNode }) {
  const { lang } = place;
  const words = jobWords(lang);
  const own = workspace(view.look);
  const group = examples(lang).find((some) => some.some(([it]) => it === kind))!;
  const example = group.find(([it]) => it === kind)![1];
  const [ask, setAsk] = useState(example);
  const fits = kindOfAsk(ask) === kind;
  const shown = fits ? ask : example;
  const { tasks, final } = useMemo(() => fromLibrary(kind, shown, lang), [kind, shown, lang]);
  const sheet = telling(tasks);
  const title = "f6-big text-[clamp(2rem,2.6vw,2.6rem)]";
  return (
    <>
      <section className="job-page-top grid items-end gap-x-12 gap-y-5 px-5 py-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:py-8">
        <div className="job-page-about">
          <a href={to(jobPlace(null, lang))} className="inline-flex min-h-11 items-center underline decoration-2 underline-offset-4 hover:no-underline">{words.all}</a>
          {heading}
          <p className="mt-2 max-w-[70ch]">{view.live ? aboutJob(place).about : `${aboutJob(place).about} ${own.demoFree}`}</p>
        </div>
        <form onSubmit={(event) => { event.preventDefault(); if (ask.trim()) onRun(ask.trim()); }} className="job-page-ask grid gap-2">
          <label className="grid gap-1 font-semibold">{words.yours}<input value={ask} maxLength={600} autoComplete="off" onChange={(event) => setAsk(event.target.value)} className="h-[3.25rem] w-full min-w-0 border-[3px] border-[var(--ink)] bg-white px-3 font-normal" /></label>
          <button type="submit" disabled={!ask.trim()} className="f6-key mb-1 min-h-[3.25rem] px-4 text-xl disabled:opacity-60">{busy ? words.instead : words.run}</button>
          <p role="status" className="leading-snug">{busy ? words.busy : view.live ? own.liveCosts : ask.trim() && !fits ? words.other : ""}</p>
        </form>
      </section>
      <section className="job-page-parts border-t-[3px] border-[var(--ink)] bg-[var(--cool)] px-5 py-6 sm:px-8 lg:py-8">
        <h2 className={title}>{words.parts(tasks.length)}</h2>
        <p className="mt-1.5">{words.partsWhy}</p>
        <ol className="mt-4 grid gap-4 md:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
          {tasks.map((task) => (
            <li key={task.id} className="flex flex-col border-[3px] border-[var(--ink)] bg-white p-4">
              <span className="flex items-center gap-3"><Portrait id={task.who} size={3} /><span className="min-w-0"><b className="block leading-tight font-semibold">{person(task.who).name}</b><span className="block text-base leading-tight">{task.needs.length ? words.waits([...new Set(task.needs.map((need) => person(tasks.find(({ id }) => id === need)!.who).name))].join(", ")) : words.starts}</span></span></span>
              <b className="f6-big mt-3 text-[1.75rem]">{task.title}</b>
              <span className="mt-2 leading-snug"><span className="font-semibold">{words.done}:</span> {task.goal}</span>
            </li>
          ))}
        </ol>
      </section>
      <div className="job-page-more grid items-start gap-x-12 gap-y-8 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-6 sm:px-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:py-8 min-[90rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,.8fr)]">
        <section aria-label={words.sample} className="job-page-sample min-w-0">
          <h2 className={title}>{words.sample}</h2>
          <div className="job-page-sheet f6-paper mt-4 border-[3px] border-[var(--ink)]"><Origin lang={lang} real={false} /><Sheet output={sheet.output} /></div>
        </section>
        <section aria-label={words.todo} className="job-page-todo">
          <h2 className={title}>{words.todo}</h2>
          <ul className="mt-4 grid list-disc gap-2.5 pl-6">{final.review.map((line) => <li key={line}>{line}</li>)}</ul>
        </section>
        <section aria-label={words.more} className="job-page-like lg:max-[90rem]:col-span-2">
          <h2 className={`${title} mb-4`}>{words.more}</h2>
          <JobLinks kinds={group.map(([it]) => it).filter((it) => it !== kind)} lang={lang} />
        </section>
      </div>
    </>
  );
}
