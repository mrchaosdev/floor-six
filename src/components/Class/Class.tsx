import { useEffect, useState } from "react";
import { Check, Link, Presentation } from "lucide-react";
import { CLASS_ASK, CLASS_LESSONS, classWords, type ClassLesson, type ClassPlan } from "@/content/class";
import type { Lang } from "@/team/jobs";
import { toClassLink } from "@/team/shareClass";

type Titles = Record<ClassLesson, string>;

/** What the class is to do today, at the top of the page for whoever opened the link. */
export function ClassTask({ plan, lang, titles, onRun, onClose, onShow }: { plan: ClassPlan | "broken"; lang: Lang; titles: Titles; onRun: (ask: string) => void; onClose: () => void; /** Without it there is nothing to show on a big screen. */ onShow?: () => void }) {
  const words = classWords(lang);
  const all = <button type="button" onClick={onClose} className="min-h-11 font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{words.all}</button>;
  if (plan === "broken") return <section aria-label={words.title} className="class-broken flex flex-wrap items-center gap-x-6 border-b-[3px] border-[var(--ink)] bg-[var(--hot2)] px-5 py-4 text-[var(--on-hot)] sm:px-8"><p role="alert" className="font-semibold">{words.broken}</p>{all}</section>;
  return (
    <section aria-labelledby="class-title" className="class-task border-b-[3px] border-[var(--ink)] bg-[var(--cool)] px-5 py-6 sm:px-8">
      <h1 id="class-title" tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{words.title}</h1>
      <p className="mt-1.5">{words.intro}</p>
      <ol className="mt-4 flex flex-wrap gap-3">
        {plan.lessons.map((id, i) => <li key={id} className="grow basis-64"><a href={`#${id}`} className="flex h-full min-h-16 items-center gap-3 border-[3px] border-[var(--ink)] bg-white px-4 py-2 font-semibold hover:bg-[var(--soft)]"><b className="f6-big text-4xl">{i + 1}</b>{titles[id]}</a></li>)}
        {plan.ask ? <li className="flex basis-full flex-wrap items-center justify-between gap-x-6 gap-y-2 border-[3px] border-[var(--ink)] bg-white px-4 py-3"><span className="flex items-center gap-3 font-semibold [overflow-wrap:anywhere]"><b className="f6-big text-4xl">{plan.lessons.length + 1}</b>{plan.ask}</span><button type="button" onClick={() => onRun(plan.ask)} className="f6-key mb-1 min-h-[3.25rem] px-5 text-xl sm:w-fit">{words.run}</button></li> : null}
      </ol>
      <div className="class-task-more mt-3 flex flex-wrap gap-x-6">{onShow ? <button type="button" onClick={onShow} className="flex min-h-11 items-center gap-2 font-semibold underline decoration-2 underline-offset-4 hover:no-underline"><Presentation aria-hidden size={20} />{words.show}</button> : null}{all}</div>
    </section>
  );
}

/** A teacher picks lessons and a job, and gets one link for everybody. */
export function MakeClass({ lang, titles }: { lang: Lang; titles: Titles }) {
  const words = classWords(lang);
  const [lessons, setLessons] = useState<ClassLesson[]>(["brief", "split"]);
  const [ask, setAsk] = useState("");
  const [copied, setCopied] = useState(false);
  const [byHand, setByHand] = useState("");
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 5000); return () => clearTimeout(timer); }, [copied]);
  const change = () => { setCopied(false); setByHand(""); };
  const send = async () => {
    const link = toClassLink({ lang, lessons, ask });
    try { await navigator.clipboard.writeText(link); setByHand(""); setCopied(true); } catch { setByHand(link); }
  };
  return (
    <section id="class" aria-labelledby="class-make-title" className="class-make scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--cool)] px-5 py-8 sm:px-8">
      <h2 id="class-make-title" className="f6-big text-[clamp(2.1rem,3vw,3rem)]">{words.make}</h2>
      <p className="mt-1.5 max-w-[80ch]">{words.makeWhy}</p>
      <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="class-make-form mt-4 grid items-start gap-x-12 gap-y-5 lg:grid-cols-2">
        <fieldset>
          <legend className="mb-2 font-semibold">{words.lessons}</legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {CLASS_LESSONS.map((id) => <li key={id}><label className="flex min-h-12 cursor-pointer items-center gap-3 border-[3px] border-[var(--ink)] bg-white px-3 py-1 leading-tight has-checked:bg-[var(--soft)]"><input type="checkbox" checked={lessons.includes(id)} onChange={(event) => { change(); setLessons(CLASS_LESSONS.filter((it) => (it === id ? event.target.checked : lessons.includes(it)))); }} className="size-5 shrink-0 accent-[var(--ink)]" />{titles[id]}</label></li>)}
          </ul>
        </fieldset>
        <div className="class-make-job grid gap-3">
          <label className="grid gap-2 font-semibold">{words.job}<input value={ask} maxLength={CLASS_ASK} autoComplete="off" placeholder={words.jobHint} onChange={(event) => { change(); setAsk(event.target.value); }} className="h-[3.25rem] w-full min-w-0 border-[3px] border-[var(--ink)] bg-white px-3 font-normal placeholder:text-[#5d6078]" /></label>
          <button type="submit" disabled={!lessons.length && !ask.trim()} className="f6-key mb-1 flex min-h-[3.25rem] items-center justify-center gap-2 px-4 text-xl disabled:opacity-60">{copied ? <Check aria-hidden size={20} /> : <Link aria-hidden size={20} />}{words.copy}</button>
          <p role="status" className="font-semibold">{copied ? words.copied : ""}</p>
          {byHand ? <label className="grid gap-1 font-semibold"><span role="alert">{words.byHand}</span><input readOnly value={byHand} onFocus={(event) => event.target.select()} className="w-full border-2 border-[var(--ink)] bg-white px-2.5 py-2 font-normal" /></label> : null}
          <p className="leading-snug">{words.privacy}</p>
        </div>
      </form>
    </section>
  );
}
