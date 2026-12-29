import { FlaskConical } from "lucide-react";
import { useDesk } from "@/dev/desk";

/** In a folder where agents may not work: said before anybody writes a job, not after. */
export function DevAway() {
  const { words: { away: say, practice }, practise } = useDesk();
  return (
    <section aria-label={say.title} className="dev-away grid justify-items-start gap-2 p-3">
      <h3 className="font-semibold text-white">{say.title}</h3>
      <p>{say.what}</p>
      <p className="text-[var(--dim)]">{say.why}</p>
      <h3 className="mt-3 font-semibold text-white">{practice.title}</h3>
      <p>{practice.what}</p>
      <button type="button" onClick={practise} className="key"><FlaskConical size={13} aria-hidden />{practice.go}</button>
    </section>
  );
}
