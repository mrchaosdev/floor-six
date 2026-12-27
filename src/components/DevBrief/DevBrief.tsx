import { useState } from "react";
import { FileCode2, Play, Send, TriangleAlert, X } from "lucide-react";
import { useDesk, useOnce } from "@/dev/desk";
import { errorOf } from "@/dev/client";
import { task } from "@/dev/demo/story";
import { nameOf } from "@/dev/tree";
import { useSettings } from "@/dev/settings";
import { DevTrust } from "../DevTrust";

/** A job for the team, how much it may cost and what it may do by itself. */
export function DevBrief({ again }: { again: boolean }) {
  const { words, lang, link, project, tell, say: speak, wish, setWish, goTo } = useDesk();
  const { brief: say } = words;
  const usual = useSettings();
  const [budget, setBudget] = useState(() => usual.budget.toFixed(2));
  const [trust, setTrust] = useState(usual.trust);
  const [busy, once] = useOnce();
  // The demo plays one job, so it does not act as if it could do another.
  const wanted = link.demo ? task(lang) : wish.text;
  const most = Number(budget.replace(",", "."));
  const dirty = project.git?.dirty ?? 0;
  const send = () => once(async () => {
    if (!wanted.trim()) return;
    try { await link.call("POST", "/jobs", { project: project.id, text: wanted.trim(), budget: budget.trim() && most > 0 ? most : null, trust, files: wish.files }); setWish({ text: "", files: [] }); } catch (error) { if (errorOf(error).code === "notAllowed") speak(say.practice); else tell(error); }
  });
  // The demo starts with one press, so its button comes before the finer points.
  const end = (
    <div className="dev-brief-end flex items-center gap-2">
      <label className="flex items-center gap-2 text-[12px] text-[var(--dim)]">{say.budget}<span className="flex items-center gap-1 text-white">$<input value={budget} onChange={(event) => setBudget(event.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" aria-label={`${say.budget} ($)`} className="field w-16 text-right text-[13px]" /></span></label>
      <button type="submit" disabled={busy || !wanted.trim()} className="key ml-auto whitespace-nowrap">{link.demo ? <Play size={13} aria-hidden /> : <Send size={13} aria-hidden />}{link.demo ? (again ? say.demoAgain : say.demoGo) : say.go}</button>
    </div>
  );
  return (
    <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="dev-brief grid gap-2.5 p-3">
      <h3 className="font-semibold text-white">{link.demo ? say.demoTitle : again ? say.next : say.title}</h3>
      {link.demo && !again ? <p className="-mt-1">{say.demo}</p> : null}
      <textarea data-part="brief" value={wanted} readOnly={link.demo} onChange={(event) => setWish({ ...wish, text: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void send(); } }} aria-label={say.text} placeholder={say.text} rows={3} className="field max-h-60 w-full resize-none py-2 text-[14px] [field-sizing:content] min-h-[4.5rem]" />
      {wish.files.length ? <ul className="-mt-1 flex flex-wrap gap-1">{wish.files.map((path) => <li key={path} title={path} className="flex items-center gap-1 bg-[var(--t5)] pl-1.5 text-[12px]"><FileCode2 size={11} aria-hidden />{nameOf(path)}<button type="button" onClick={() => setWish({ ...wish, files: wish.files.filter((one) => one !== path) })} aria-label={say.dropFile(nameOf(path))} title={say.dropFile(nameOf(path))} className="icon size-5!"><X size={11} /></button></li>)}</ul> : null}
      {dirty && !link.demo ? <p className="-mt-1 flex gap-1.5 text-[12px] text-[var(--sun)]"><TriangleAlert size={12} aria-hidden className="mt-0.5 shrink-0" /><span>{say.dirty(dirty)} <button type="button" onClick={() => goTo("git")} className="min-h-0! underline hover:text-white">{say.toGit}</button></span></p> : null}
      {link.demo ? end : null}
      <DevTrust name="dev-brief-trust" value={trust} words={words} onChange={setTrust} />
      {link.demo ? null : end}
    </form>
  );
}
