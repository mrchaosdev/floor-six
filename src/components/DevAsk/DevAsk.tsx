import { useEffect, useRef } from "react";
import type { Question } from "@/dev/desk";
import { cn } from "@/lib/cn";

/** One question over everything else. Escape is the same as walking away. */
export function DevAsk({ question, onAnswer }: { question: Question; onAnswer: (id: string | null) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  return (
    <dialog ref={box} aria-labelledby="dev-ask-title" onCancel={(event) => { event.preventDefault(); onAnswer(null); }} className="dev-ask m-auto w-[min(26rem,calc(100vw-2rem))] border border-[var(--t3)] bg-[var(--t0)] p-4 text-[var(--t4)] backdrop:bg-black/50">
      <h2 id="dev-ask-title" className="text-[15px] font-semibold text-white">{question.title}</h2>
      <p className="mt-1">{question.text}</p>
      {question.code ? <pre className="code mt-2 bg-[var(--t1)] p-2 text-[12px] whitespace-pre-wrap">{question.code}</pre> : null}
      <div className="dev-ask-answers mt-4 flex flex-wrap justify-end gap-2">
        {question.answers.map(({ id, label, look }) => <button key={id} type="button" onClick={() => onAnswer(id)} className={cn(look === "main" ? "key" : "soft", look === "danger" && "bg-[#ff938b] text-[#14182f] hover:bg-[#ffb3ad] hover:text-[#14182f]")}>{label}</button>)}
      </div>
    </dialog>
  );
}
