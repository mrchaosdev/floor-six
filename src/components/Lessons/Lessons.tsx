import { ArrowDown } from "lucide-react";
import { checker } from "@/content/checker";
import { lesson } from "@/content/lesson";
import { pageWords } from "@/content/pages";
import type { View } from "@/team/director";
import { Checker } from "../Checker";
import { Enough } from "../Enough";
import { Timesheet } from "../Timesheet";

/** The page to learn on: when a team is worth it, why somebody checks, and how the last job went. */
export function Lessons({ view }: { view: View }) {
  const { look } = view;
  const { lang } = look;
  const words = pageWords(lang);
  const parts = [["enough", lesson(lang).enough.title], ["check", checker(lang).title], ...(view.bars.length ? [["timesheet", look.ui.sheetTitle]] : [])];
  return (
    <>
      <div className="lessons flex flex-wrap items-end justify-between gap-x-12 gap-y-4 px-5 py-6 sm:px-8 lg:py-8">
        <div className="lessons-intro">
          <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{words.learnTitle}</h1>
          <p className="mt-2 max-w-[80ch] text-lg leading-snug">{words.learnIntro}</p>
        </div>
        <ol className="flex flex-wrap gap-3">
          {parts.map(([id, title], i) => <li key={id}><a href={`#${id}`} className="f6-key plain flex min-h-11 items-center gap-2 px-4 py-1.5"><span>{i + 1}. {title}</span><ArrowDown aria-hidden size={18} className="shrink-0" /></a></li>)}
        </ol>
      </div>
      <Enough look={look} />
      <Checker key={lang} lang={lang} />
      <Timesheet view={view} />
    </>
  );
}
