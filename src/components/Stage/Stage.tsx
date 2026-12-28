import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import type { Course, Drill } from "@/content/course";
import { cn } from "@/lib/cn";
import type { Lang } from "@/team/jobs";
import { stepsOf } from "./steps";

const WORDS = {
  en: { title: "On the big screen", back: "Back", next: "Next", close: "Close", ask: "What do you think? Press Next for the answer." },
  vi: { title: "Trình chiếu", back: "Lùi", next: "Tiếp", close: "Đóng", ask: "Cả lớp nghĩ sao? Bấm Tiếp để xem đáp án." },
};

/** The lessons for a whole room: big words, one answer at a time. Arrow keys, space and a clicker all work. */
export function Stage({ drills, course, lang, onClose }: { drills: Drill[]; course: Course; lang: Lang; onClose: () => void }) {
  const words = WORDS[lang];
  const steps = stepsOf(drills);
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const line = useRef<HTMLLIElement>(null);
  useEffect(() => { line.current?.scrollIntoView({ block: "nearest" }); }, [at]);
  const move = (by: number) => setAt((now) => Math.min(steps.length - 1, Math.max(0, now + by)));
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    // Without the bars of the browser, where it lets us.
    void document.documentElement.requestFullscreen?.().catch(() => {});
    return () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);
  const { lesson, shown } = steps[at];
  const { title, task, lines, end } = drills[lesson];
  const over = shown > lines.length;
  const now = shown > 0 && !over ? lines[shown - 1] : null;
  const button = "flex min-h-[3.2rem] items-center gap-2 border-[3px] border-current px-5 text-2xl font-semibold hover:bg-white hover:text-[var(--t0)] disabled:opacity-40";
  return (
    <dialog ref={dialog} aria-label={words.title} onClose={onClose}
      onKeyDown={(event) => {
        const by = { ArrowRight: 1, PageDown: 1, " ": 1, ArrowLeft: -1, PageUp: -1 }[event.key];
        if (!by) return;
        // Space on a button would press it as well.
        event.preventDefault();
        move(by);
      }}
      className="stage fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-[var(--t0)] p-0 text-left text-white">
      <div className="stage-body flex h-full flex-col gap-[2.2vh] px-[4vw] py-[3vh]">
        <div className="stage-head flex items-start gap-6">
          <h2 className="f6-big mr-auto text-[clamp(2.4rem,9vh,8rem)] text-[var(--hot2)]">{title}</h2>
          <button type="button" aria-label={words.close} title={words.close} onClick={() => dialog.current?.close()} className="grid size-12 shrink-0 place-items-center border-[3px] border-current hover:bg-white hover:text-[var(--t0)]"><X aria-hidden /></button>
        </div>
        <div className="stage-now flex min-h-0 flex-1 flex-col gap-[2.2vh] overflow-y-auto">
          {over ? <p className="f6-big m-auto max-w-[24em] text-center text-[clamp(2rem,9vh,8rem)] leading-[1.05]">{end}</p> : (
            <>
              <p className="text-[clamp(1.3rem,4.6vh,4rem)] leading-tight">{task}</p>
              <ul className="grid gap-[1.2vh] md:grid-cols-2">
                {lines.map(([text, fits], i) => {
                  const open = i < shown;
                  return <li key={text} ref={i === shown - 1 ? line : undefined} className={cn("flex items-center gap-[max(.6rem,1vw)] border-[3px] px-[max(.6rem,1.2vw)] py-[1vh] text-[clamp(1.2rem,4.6vh,4rem)] leading-tight font-semibold", !open ? "border-white/50" : fits ? "border-[var(--cool)] bg-[var(--cool)] text-[var(--t0)]" : "border-white/25 text-white/75", i === shown - 1 && "outline-4 -outline-offset-4 outline-[var(--hot2)]")}>{open ? fits ? <Check aria-hidden className="size-[1.1em] shrink-0" strokeWidth={3} /> : <X aria-hidden className="size-[1.1em] shrink-0" strokeWidth={3} /> : <span aria-hidden className="size-[.9em] shrink-0 border-[3px] border-current" />}{text}</li>;
                })}
              </ul>
            </>
          )}
        </div>
        {/* Outside of what scrolls, so the answer is there on a small screen too. */}
        <p aria-live="polite" className="text-[clamp(1.4rem,5.4vh,4.6rem)] leading-tight empty:hidden">{over ? null : now ? <><b className="font-semibold text-[var(--hot2)]">{now[1] ? course.yes : course.no}</b> {now[2]}</> : words.ask}</p>
        <div className="stage-foot flex items-center justify-end gap-3">
          <span className="mr-auto text-2xl">{lesson + 1}/{drills.length}</span>
          <button type="button" disabled={at === 0} onClick={() => move(-1)} className={button}><ArrowLeft aria-hidden />{words.back}</button>
          <button type="button" autoFocus onClick={() => (at === steps.length - 1 ? dialog.current?.close() : move(1))} className={button}>{at === steps.length - 1 ? words.close : words.next}<ArrowRight aria-hidden /></button>
        </div>
      </div>
    </dialog>
  );
}
