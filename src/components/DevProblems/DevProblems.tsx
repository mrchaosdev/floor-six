import type { ReactNode } from "react";
import { CircleCheck, CircleX, Send, TriangleAlert } from "lucide-react";
import { useDesk } from "@/dev/desk";
import { nameOf, parentOf } from "@/dev/tree";
import type { Problem } from "@/dev/problems";
import { isOver } from "@/dev/store";

/** Everything that went wrong with a file and a line to it, from tests, type checks, lints and whoever checks. */
export function DevProblems({ head }: { head: ReactNode }) {
  const { problems, words, project, openNamed, book, link, setWish, setPinned, goTo, say: speak } = useDesk();
  const { problems: say } = words;
  const fix = (all: Problem[]) => {
    const text = all.map(({ path, line, text }) => `${path}:${line} ${text}`).join("\n");
    // Somebody who is on it already gets a note. Nobody at work: it becomes a job.
    if (book && !isOver(book)) {
      const maker = book.agents.find(({ id }) => book.files[id]?.files.some(({ path }) => all[0].path.endsWith(path))) ?? book.agents.find(({ role }) => role === "coder") ?? book.agents[0];
      if (!maker) return speak(say.wait);
      setPinned((old) => [...old, ...all.map(({ path, line, text }) => ({ agent: maker.id, paper: "tests" as const, version: book.files[maker.id]?.version ?? 1, path, line, quote: null, text }))]);
      return goTo("you");
    }
    if (link.demo) return speak(words.brief.demo);
    setWish({ text: `${say.fixThis}\n${text}`, files: [...new Set(all.map(({ path }) => path))] });
    goTo("you");
  };
  return (
    <section aria-label={say.title} className="dev-problems flex h-full min-h-0 flex-col">
      <div className="dev-problems-head head">{head}{project.team && problems.length > 1 ? <button type="button" onClick={() => fix(problems)} className="soft min-h-[22px] py-0"><Send size={12} aria-hidden />{say.fixAll(problems.length)}</button> : null}</div>
      {problems.length ? (
        <ul className="min-h-0 flex-1 overflow-auto pb-2">
          {problems.map((problem) => {
            const { path, line, column, text, level, from } = problem;
            const Sign = level === "error" ? CircleX : TriangleAlert;
            return (
              <li key={`${path}${line}${text}${from}`} className="group flex items-start gap-2 pr-1 pl-3 hover:bg-[var(--t5)]">
                <button type="button" onClick={() => openNamed(path, { line, column: column ?? undefined })} className="flex min-h-0! min-w-0 flex-1 items-start gap-2 py-1 text-left">
                  <Sign size={13} aria-label={say.levels[level]} className={level === "error" ? "mt-0.5 shrink-0 text-[var(--red)]" : "mt-0.5 shrink-0 text-[var(--sun)]"} />
                  <span className="min-w-0"><span className="text-white">{text}</span> <span className="text-[12px] whitespace-nowrap text-[var(--blue)]" title={path}>{nameOf(path)}:{line}</span> <span className="text-[12px] text-[var(--dim)]">{parentOf(path)}{parentOf(path) ? " · " : ""}{from}</span></span>
                </button>
                {project.team ? <button type="button" onClick={() => fix([problem])} title={say.fix} aria-label={`${say.fix}: ${text}`} className="icon"><Send size={12} /></button> : null}
              </li>
            );
          })}
        </ul>
      ) : <p className="flex items-center gap-2 px-3 text-[var(--dim)]"><CircleCheck size={13} aria-hidden className="text-[var(--green)]" />{say.none}</p>}
    </section>
  );
}
