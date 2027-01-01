import { Suspense, lazy, useEffect, useState } from "react";
import { ArrowDown, Check, Presentation } from "lucide-react";
import { CLASS_LESSONS, classWords, type ClassLesson } from "@/content/class";
import { checker } from "@/content/checker";
import { course } from "@/content/course";
import { lesson } from "@/content/lesson";
import { mishap } from "@/content/mishap";
import { pageWords } from "@/content/pages";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import { ClassTask, MakeClass, useClass } from "../Class";
import { Stage } from "../Stage";
import { Checker } from "../Checker";
import { Enough } from "../Enough";
import { Learned } from "../Learned";
import { Mishap } from "../Mishap";
import { Timesheet } from "../Timesheet";
import { useLearned } from "@/team/progress";
import { learnedWords } from "@/content/learned";
import { Drill } from "./Drill";

// Lessons about code are for who came from the desk of the developer.
const CodeLessons = lazy(() => import("./CodeLessons"));

/** The page to learn on: seven short lessons, what to remember from them, and how the last job went. */
export function Lessons({ director, view, onRun }: { director: Director; view: View; /** Gives the team the job of the class. */ onRun: (ask: string) => void }) {
  const { look } = view;
  const { lang } = look;
  const words = pageWords(lang);
  const lessons = course(lang);
  const [given, closeClass] = useClass(director);
  const [stage, setStage] = useState(false);
  const learned = useLearned();
  // The first time, this page arrives after the address was looked at.
  useEffect(() => { if (location.hash && !location.hash.includes("=")) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" }); }, []);
  /** Whoever came with a link from a teacher sees those lessons and nothing else. */
  const set = given && given !== "broken" ? given.lessons : null;
  const wanted = (id: ClassLesson) => !set || set.includes(id);
  const drills = lessons.drills.filter(({ id }) => wanted(id));
  const titles = { ...Object.fromEntries(lessons.drills.map(({ id, title }) => [id, title])), check: checker(lang).title, enough: lesson(lang).enough.title, mishap: mishap(lang).title } as Record<ClassLesson, string>;
  const parts = [...lessons.drills.map(({ id, title }) => [id, title]), ...CLASS_LESSONS.slice(4).map((id) => [id, titles[id]]), ["learned", learnedWords(lang).title], ...(view.bars.length ? [["timesheet", look.ui.sheetTitle]] : [])];
  return (
    <>
      {given ? <ClassTask plan={given} lang={lang} titles={titles} onRun={onRun} onClose={closeClass} onShow={drills.length ? () => setStage(true) : undefined} /> : null}
      {stage ? <Stage drills={drills} course={lessons} lang={lang} onClose={() => setStage(false)} /> : null}
      {set ? null : <div className="lessons grid gap-x-12 gap-y-3 px-5 py-6 sm:px-8">
        <div className="lessons-intro">
          <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{words.learnTitle}</h1>
          <p className="mt-2 max-w-[80ch] text-lg leading-snug">{words.learnIntro}</p>
        </div>
        <ol className="flex flex-wrap gap-x-5 gap-y-1 max-sm:grid">
          {parts.map(([id, title], i) => <li key={id}><a href={`#${id}`} className="flex min-h-11 items-center gap-1.5 font-semibold underline decoration-2 underline-offset-4 hover:no-underline lg:min-h-8"><span>{i + 1}. {title}</span>{learned.some((one) => one === id) ? <Check aria-hidden size={18} className="shrink-0" /> : <ArrowDown aria-hidden size={18} className="shrink-0" />}</a></li>)}
        </ol>
        <div className="lessons-for flex flex-wrap gap-x-6 gap-y-1">
          <button type="button" onClick={() => setStage(true)} className="flex min-h-11 items-center gap-2 border-[3px] border-[var(--ink)] bg-white px-3.5 font-semibold hover:bg-[var(--soft)]"><Presentation aria-hidden size={20} />{classWords(lang).show}</button>
          <a href="#class" className="flex min-h-11 items-center gap-1.5 font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{classWords(lang).make}<ArrowDown aria-hidden size={18} /></a>
        </div>
      </div>}
      {look.id === "night" && !set ? <Suspense><CodeLessons /></Suspense> : null}
      {drills.length ? <div className={cn("lessons-drills grid gap-4 px-5 pb-8 sm:px-8", drills.length > 1 && "md:grid-cols-2", drills.length === 3 && "min-[90rem]:grid-cols-3", drills.length === 4 && "min-[110rem]:grid-cols-4", set && "pt-8", look.id === "night" && !set && "border-t-[3px] border-[var(--ink)] pt-8")}>
        {drills.map((one, i) => <Drill key={lang + one.id} lesson={one} words={lessons} n={i + 1} />)}
      </div> : null}
      {wanted("check") ? <Checker key={lang} lang={lang} /> : null}
      {wanted("enough") ? <Enough look={look} /> : null}
      {wanted("mishap") ? <Mishap key={`mishap${lang}`} lang={lang} /> : null}
      <Learned lang={lang} lessons={set ?? CLASS_LESSONS} titles={titles} />
      {set ? null : <Timesheet view={view} />}
      {set ? null : <MakeClass key={`class${lang}`} lang={lang} titles={titles} />}
    </>
  );
}
