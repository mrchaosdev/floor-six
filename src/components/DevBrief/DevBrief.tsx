import { useState } from "react";
import { Send } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk } from "@/dev/desk";
import { task } from "@/dev/demo/story";
import type { Trust } from "@/dev/wire";

const TRUSTS: Trust[] = ["askAll", "askSome", "inFolder"];

/** A job for the team, how much it may cost and what it may do by itself. */
export function DevBrief({ again }: { again: boolean }) {
  const { words, lang, link, project, tell } = useDesk();
  const { brief: say } = words;
  const [text, setText] = useState("");
  const [budget, setBudget] = useState("0.50");
  const [trust, setTrust] = useState<Trust>("askSome");
  const [busy, setBusy] = useState(false);
  // The demo plays one job, so it does not act as if it could do another.
  const wanted = link.demo ? task(lang) : text;
  const most = Number(budget.replace(",", "."));
  const send = async () => {
    if (!wanted.trim() || busy) return;
    setBusy(true);
    try { await link.call("POST", "/jobs", { project: project.id, text: wanted.trim(), budget: budget.trim() && most > 0 ? most : null, trust, files: [] }); setText(""); } catch (error) { tell(error); }
    setBusy(false);
  };
  return (
    <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="dev-brief grid gap-2.5 p-3">
      <h3 className="font-semibold text-white">{again ? say.next : say.title}</h3>
      <textarea value={wanted} readOnly={link.demo} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void send(); } }} aria-label={say.text} placeholder={say.text} rows={3} className="field w-full resize-none py-2 text-[14px] [field-sizing:content] min-h-[4.5rem]" />
      {link.demo ? <p className="-mt-1 text-[12px] text-[var(--dim)]">{say.demo}</p> : null}
      <fieldset className="grid gap-1">
        <legend className="mb-1 text-[12px] text-[var(--dim)]">{say.trust}</legend>
        {TRUSTS.map((id) => (
          <label key={id} className={cn("flex cursor-pointer items-baseline gap-2 border px-2.5 py-1.5 has-focus-visible:outline-2 has-focus-visible:outline-[var(--sun)]", trust === id ? "border-[var(--sun)] bg-[var(--t5)] text-white" : "hover:bg-[var(--t5)]")}>
            <input type="radio" name="dev-trust" checked={trust === id} onChange={() => setTrust(id)} className="translate-y-0.5 accent-[var(--sun)]" />
            <span><b className="block font-semibold">{say.trusts[id][0]}</b><span className="text-[12px] text-[var(--dim)]">{say.trusts[id][1]}</span></span>
          </label>
        ))}
      </fieldset>
      <div className="dev-brief-end flex items-center gap-2">
        <label className="flex items-center gap-2 text-[12px] text-[var(--dim)]">{say.budget}<span className="flex items-center gap-1 text-white">$<input value={budget} onChange={(event) => setBudget(event.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" aria-label={`${say.budget} ($)`} className="field w-16 text-right text-[13px]" /></span></label>
        <button type="submit" disabled={busy || !wanted.trim()} className="key ml-auto whitespace-nowrap"><Send size={13} aria-hidden />{say.go}</button>
      </div>
    </form>
  );
}
