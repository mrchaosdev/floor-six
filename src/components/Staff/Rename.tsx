import { useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { NAME_LENGTH } from "@/team/staff";

/** A name you can type over. Enter or leaving the field keeps it, Escape does not, and an empty one brings the first name back. */
export function Rename({ name, label, taken, onRename }: { name: string; label: string; taken: (name: string) => string; onRename: (name: string) => boolean }) {
  const [typed, setTyped] = useState(name);
  const [problem, setProblem] = useState("");
  const drop = useRef(false);
  const keep = () => {
    if (drop.current || typed === name) { drop.current = false; setTyped(name); return setProblem(""); }
    if (!onRename(typed)) { setProblem(taken(typed.trim())); return setTyped(name); }
    setProblem("");
    // Cleaned up to the name it already was: nothing re-renders, so show it again.
    setTyped(name);
  };
  return (
    <h3>
      <span className="sr-only">{name}</span>
      <label className="group flex w-full max-w-[13rem] cursor-text items-center gap-2 border-b-[3px] border-dashed border-[var(--ink)]/40 focus-within:border-solid focus-within:border-[var(--ink)] hover:border-[var(--ink)]">
        <input aria-label={`${label} ${name}`} value={typed} maxLength={NAME_LENGTH} spellCheck={false} autoComplete="off" onChange={(event) => { setTyped(event.target.value); setProblem(""); }} onBlur={keep}
          onKeyDown={(event) => { if (event.key === "Escape") drop.current = true; if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur(); }} className="f6-big w-full min-w-0 bg-transparent py-0.5 text-4xl" />
        <Pencil size={18} aria-hidden className="shrink-0" />
      </label>
      <span role="status" className="block text-base font-normal">{problem}</span>
    </h3>
  );
}
