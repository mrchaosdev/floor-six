import { Suspense, lazy } from "react";
import { ArrowDown } from "lucide-react";
import { checker } from "@/content/checker";
import { course } from "@/content/course";
import { lesson } from "@/content/lesson";
import { pageWords } from "@/content/pages";
import type { View } from "@/team/director";
import { Checker } from "../Checker";
import { Enough } from "../Enough";
import { Timesheet } from "../Timesheet";
import { Drill } from "./Drill";

// Lessons about code are for who came from the desk of the developer.
const DevLessons = lazy(() => import("../DevLessons").then((all) => ({ default: all.DevLessons })));
const DevChecker = lazy(() => import("../DevChecker").then((all) => ({ default: all.DevChecker })));

/** The page to learn on: six short lessons, and how the last job went. */
export function Lessons({ view }: { view: View }) {
  const { look } = view;
  const { lang } = look;
  const words = pageWords(lang);
  const lessons = course(lang);
  const parts = [...lessons.drills.map(({ id, title }) => [id, title]), ["check", checker(lang).title], ["enough", lesson(lang).enough.title], ...(view.bars.length ? [["timesheet", look.ui.sheetTitle]] : [])];
  return (
    <>
      <div className="lessons grid gap-x-12 gap-y-3 px-5 py-6 sm:px-8">
        <div className="lessons-intro">
          <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{words.learnTitle}</h1>
          <p className="mt-2 max-w-[80ch] text-lg leading-snug">{words.learnIntro}</p>
        </div>
        <ol className="flex flex-wrap gap-x-5 gap-y-1 max-sm:grid">
          {parts.map(([id, title], i) => <li key={id}><a href={`#${id}`} className="flex min-h-11 items-center gap-1.5 font-semibold underline decoration-2 underline-offset-4 hover:no-underline lg:min-h-8"><span>{i + 1}. {title}</span><ArrowDown aria-hidden size={18} className="shrink-0" /></a></li>)}
        </ol>
      </div>
      {look.id === "night" ? <Suspense><DevLessons key={`l${lang}`} lang={lang} /><DevChecker key={`c${lang}`} lang={lang} /></Suspense> : null}
      <div className="lessons-drills grid gap-4 px-5 pb-8 sm:px-8 md:grid-cols-2 min-[110rem]:grid-cols-4">
        {lessons.drills.map((one, i) => <Drill key={lang + one.id} lesson={one} words={lessons} n={i + 1} />)}
      </div>
      <Checker key={lang} lang={lang} />
      <Enough look={look} />
      <Timesheet view={view} />
    </>
  );
}
