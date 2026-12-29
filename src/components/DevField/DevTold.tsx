import { useEffect, useRef, useState } from "react";
import { toldTo, tokensIn } from "@/dev/crew";
import { useDesk } from "@/dev/desk";
import type { Mate, Skill } from "@/dev/wire";

/** Everything that somebody is told before their work, word for word. */
export function DevTold({ mate, skills, onClose }: { mate: Mate; skills: Skill[]; onClose: () => void }) {
  const { tell, words: { crew: say } } = useDesk();
  const box = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  useEffect(() => { box.current?.showModal(); toldTo(mate.role, skills).then(setText, tell); }, []);
  return (
    <dialog ref={box} aria-label={say.toldTitle(mate.name)} onCancel={(event) => { event.preventDefault(); onClose(); }} className="dev-told m-auto w-[min(46rem,calc(100vw-2rem))] border border-[var(--t3)] bg-[var(--t0)] p-4 text-[var(--t4)] backdrop:bg-black/50">
      <h2 className="text-[15px] font-semibold text-white">{say.toldTitle(mate.name)}</h2>
      <p className="mt-1 text-[12px] text-[var(--dim)]">{say.tokens(tokensIn(text))}</p>
      <pre tabIndex={0} className="mt-3 max-h-[60vh] overflow-auto bg-[var(--t1)] p-3 font-[inherit] leading-[1.6] whitespace-pre-wrap">{text}</pre>
      <div className="dev-told-keys mt-4 flex justify-end"><button type="button" onClick={onClose} className="key">{say.close}</button></div>
    </dialog>
  );
}
