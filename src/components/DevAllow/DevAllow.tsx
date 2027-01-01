import { useEffect, useState, type KeyboardEvent } from "react";
import { Hand } from "lucide-react";
import { useDesk } from "@/dev/desk";
import { inkOf } from "@/dev/faces";
import { STILL_ASKED, addRule, canBeRule, ruleOf } from "@/dev/rules";
import type { Asked } from "@/dev/store";
import type { AskAnswer } from "@/dev/wire";

/** Letters that cannot be seen or that turn the reading order round. They could hide what a command does. */
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
export const showHidden = (text: string) => text.replace(HIDDEN, (letter) => `<U+${letter.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}>`);

/** An agent wants to run something that needs a yes. The command is shown whole, however long it is. */
export function DevAllow({ asked }: { asked: Asked }) {
  const { book, words, link, tell, project } = useDesk();
  const { allow: say } = words;
  const agent = book?.agents.find(({ id }) => id === asked.agent);
  const name = agent?.name ?? asked.agent ?? "";
  // A card that jumps in under the mouse must not take a press that was meant for something else.
  const [ready, setReady] = useState(false);
  const [sent, setSent] = useState(false);
  const [hint, setHint] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setReady(true), 700); return () => clearTimeout(timer); }, []);
  const answer = async (answer: AskAnswer) => { if (!ready || sent) return; setSent(true); try { await link.call("POST", `/asks/${asked.id}`, { answer }); } catch (error) { tell(error); setSent(false); } };
  /** The answer for now, and the rule for every job after this one. When the rule was not kept, nothing is answered. */
  const always = async (kind: "run" | "never") => { if (!ready || sent) return; setSent(true); try { await addRule(link, project.id, kind, ruleOf(asked)); await link.call("POST", `/asks/${asked.id}`, { answer: kind === "run" ? "job" : "no" }); } catch (error) { tell(error); setSent(false); } };
  // In the recording there are no commands to have rules for.
  const rules = !link.demo && canBeRule(ruleOf(asked));
  const notEnter = (event: KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); setHint(true); } };
  const command = showHidden(asked.command);
  return (
    <section role="alertdialog" aria-label={say.title(name)} className="dev-allow border border-[var(--sun)] bg-[var(--t1)]">
      <h3 className="flex items-center gap-2 bg-[var(--sun)] px-3 py-1.5 font-semibold text-[#14182f]"><Hand size={14} aria-hidden className="shrink-0" />{say.title(name)}</h3>
      <div className="dev-allow-body p-3">
        <pre className="code border bg-[#070a18] p-2 text-[12.5px] break-all whitespace-pre-wrap text-white">{command}</pre>
        {command === asked.command ? null : <p className="mt-1 font-semibold text-[var(--red)]">{say.hidden}</p>}
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 [&_dt]:text-[var(--dim)]">
          <dt>{say.risk}</dt><dd className="font-semibold text-[var(--sun)]">{asked.risk}</dd>
          <dt>{say.where}</dt><dd className="code text-[12px] break-all">{showHidden(asked.cwd)}</dd>
          <dt style={{ color: inkOf(agent) }}>{say.why(name)}</dt><dd>{asked.why}</dd>
        </dl>
        <div className="dev-allow-answers mt-3 grid grid-cols-3 gap-2">
          <button type="button" disabled={sent} onClick={() => void answer("no")} className="key px-1">{say.no}</button>
          <button type="button" disabled={sent} onKeyDown={notEnter} onClick={() => void answer("once")} className="soft px-1">{say.once}</button>
          <button type="button" disabled={sent} onKeyDown={notEnter} onClick={() => void answer("job")} className="soft px-1">{say.job}</button>
        </div>
        {rules ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--dim)]">{say.always}
            {STILL_ASKED.includes(asked.risk) ? null : <button type="button" disabled={sent} onKeyDown={notEnter} onClick={() => void always("run")} title={say.alwaysWhat} className="underline underline-offset-2 hover:text-white pointer-coarse:min-h-11">{say.run}</button>}
            <button type="button" disabled={sent} onKeyDown={notEnter} onClick={() => void always("never")} title={say.alwaysWhat} className="underline underline-offset-2 hover:text-white pointer-coarse:min-h-11">{say.never}</button>
          </p>
        ) : null}
        {hint ? <p role="status" className="mt-2 text-[var(--sun)]">{say.key}</p> : null}
      </div>
    </section>
  );
}
