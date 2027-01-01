import { useEffect, useRef, useState } from "react";
import { Check, Copy, Play } from "lucide-react";
import { cn } from "@/lib/cn";
import { backWords } from "@/content/back";
import type { Director } from "@/team/director";
import type { Back as Asked } from "@/team/library/ask";
import { person } from "@/team/staff";
import { workspace } from "@/content/workspace";
import { Words } from "../Word";
import { Field } from "./Field";

/** What the lead says before a job starts: a few things to press when the request is vague, or a plain no with what you can do instead. */
export function Back({ director, back, typed, onType, onSend }: { director: Director; back: Asked; typed: string; onType: (text: string) => void; onSend: (text: string) => void }) {
  const words = backWords(back.lang);
  const lead = person("lead").name;
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { setPicked({}); setCopied(""); heading.current?.focus({ preventScroll: true }); }, [back]);
  const start = (answers: string[]) => { onType(""); void director.answerBack(answers); };
  const card = "border-[3px] border-[var(--ink)] bg-white p-4";
  const given = <p className="leading-snug [overflow-wrap:anywhere]">{words.given}: <b className="font-semibold">{back.ask.split("\n", 1)[0].slice(0, 200)}</b></p>;
  if (back.kind === "vague") {
    const answers = back.questions.flatMap(({ id }) => (picked[id] ? [picked[id]] : []));
    return (
      <div className="back-vague flex flex-col gap-4">
        <div className="back-vague-title"><h2 ref={heading} tabIndex={-1} className="f6-big mb-1 text-[2.6rem] outline-none">{workspace(director.view.look).asks(lead)}</h2>{given}</div>
        <div className="back-questions grid gap-4 2xl:grid-cols-2">
          {back.questions.map(({ id, ask, choices }) => (
            <fieldset key={id}>
              <legend className="mb-1.5 text-xl font-semibold">{ask}</legend>
              <span className="grid grid-cols-3 gap-2">
                {choices.map((one) => <button key={one} type="button" aria-pressed={picked[id] === one} onClick={() => setPicked({ ...picked, [id]: picked[id] === one ? "" : one })} className="min-h-14 border-[3px] border-[var(--ink)] bg-white px-2 py-1 leading-tight font-semibold hover:bg-[var(--cool)] aria-pressed:bg-[var(--ink)] aria-pressed:text-[var(--soft)]">{one}</button>)}
              </span>
            </fieldset>
          ))}
        </div>
        <div className="back-go flex flex-wrap gap-x-3 gap-y-2">
          <button type="button" disabled={!answers.length} onClick={() => start(answers)} className="f6-key mb-1 flex min-h-13 grow items-center justify-center gap-2 px-6 text-xl disabled:opacity-50"><Play size={19} aria-hidden />{words.answer}</button>
          <button type="button" onClick={() => start([])} className="f6-key plain mb-1 min-h-13 grow px-6">{words.skip(lead)}</button>
        </div>
        <p className="leading-snug">{words.skipWhy(lead)}</p>
        <div className="back-type mt-auto"><Field lang={director.view.look.lang} value={typed} onChange={onType} onSend={() => onSend(typed)} label={words.type} send={words.answer} /></div>
      </div>
    );
  }
  const copy = () => navigator.clipboard.writeText(back.prompt).then(() => setCopied("yes"), () => setCopied("no"));
  return (
    <div className="back-none flex flex-col gap-4">
      <div className="back-none-title">
        <h2 ref={heading} tabIndex={-1} className="f6-big mb-1 text-[2.6rem] outline-none">{words.none}</h2>
        {given}
        <p className="leading-snug">{words.noneWhy}</p>
        {back.care ? <p className="mt-2 border-l-[6px] border-[var(--hot)] bg-white px-3 py-2 leading-snug font-semibold">{back.care}</p> : null}
      </div>
      <div className="back-ways grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className={cn("back-take", card, "flex flex-col")}>
          <h3 className="text-xl font-semibold">{words.take}</h3>
          <p className="mt-1 leading-snug"><Words lang={back.lang}>{words.takeWhy}</Words></p>
          <button type="button" onClick={() => void copy()} className="f6-key mt-3 mb-1 flex min-h-12 items-center justify-center gap-2 px-5 text-lg">{copied === "yes" ? <Check size={19} aria-hidden /> : <Copy size={19} aria-hidden />}{copied === "yes" ? words.copied : words.copy}</button>
          {copied === "no" ? <p role="alert" className="mt-1 font-semibold">{words.failed}</p> : null}
          <pre tabIndex={0} aria-label={words.take} className="mt-3 max-h-[15rem] overflow-y-auto border-2 border-[var(--ink)]/30 p-2.5 font-[inherit] text-base leading-snug whitespace-pre-wrap [overflow-wrap:anywhere]">{back.prompt}</pre>
        </section>
        <div className="back-here flex flex-col gap-4">
          <section className={cn("back-near", card)}>
            <h3 className="text-xl font-semibold">{back.close ? words.close : words.here}</h3>
            <ul className="mt-2.5 grid gap-2">{back.near.map((ask) => <li key={ask}><button type="button" onClick={() => onSend(ask)} className="flex min-h-12 w-full items-center gap-2.5 border-2 border-[var(--ink)] px-3 py-1 text-left leading-tight hover:bg-[var(--cool)]"><Play size={17} aria-hidden className="shrink-0" />{ask}</button></li>)}</ul>
          </section>
          <section className={cn("back-blank", card)}>
            <h3 className="text-xl font-semibold">{words.blank}</h3>
            <p className="mt-1 leading-snug">{words.blankWhy}</p>
            <button type="button" onClick={() => start([])} className="f6-key plain mt-3 mb-1 min-h-11 px-5">{words.blankGet}</button>
          </section>
        </div>
      </div>
      <div className="back-other mt-auto"><Field lang={director.view.look.lang} value={typed} onChange={onType} onSend={() => onSend(typed)} label={words.other} send={workspace(director.view.look).give} /></div>
    </div>
  );
}
