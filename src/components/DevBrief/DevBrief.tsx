import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { FolderOpen, Play, Plug, Send, X } from "lucide-react";
import { money, useDesk, useOnce } from "@/dev/desk";
import { guessOf } from "@/dev/estimate";
import { errorOf } from "@/dev/client";
import { task } from "@/dev/demo/task";
import { gapIn } from "@/content/dev-recipes";
import { cn } from "@/lib/cn";
import { bare, isFolder, mentionAt, offered } from "@/dev/mention";
import { nameOf, parentOf } from "@/dev/tree";
import type { Found } from "@/dev/wire";
import { isConnected } from "@/dev/makers";
import { useSettings } from "@/dev/settings";
import { isOver } from "@/dev/store";
import { DevIcon } from "../DevIcon";
import { DevRecipes } from "../DevRecipes";
import { DevTrust } from "../DevTrust";
import { DevWhip } from "../DevWhip";
import { Mic } from "../Mic";

/** A job for the team, how much it may cost and what it may do by itself. */
export function DevBrief({ again }: { again: boolean }) {
  const { words, lang, link, project, book, books, tell, open, openFile, practise, wish, setWish, crew: { crew }, makers: { makers } } = useDesk();
  const { brief: say } = words;
  const usual = useSettings();
  const coder = crew?.mates.find(({ role }) => role === "coder");
  const [budget, setBudget] = useState(() => usual.budget?.toFixed(2) ?? "");
  const [trust, setTrust] = useState(usual.trust);
  const [busy, once] = useOnce();
  /** The server said that agents may not work in this folder. */
  const [locked, setLocked] = useState(false);
  // The demo plays one job, so it does not act as if it could do another.
  const wanted = link.demo ? task(lang) : wish.text;
  const most = Number(budget.replace(",", "."));
  const guess = link.demo || !crew ? null : guessOf(books, crew.mates);
  const send = () => once(async () => {
    if (!wanted.trim()) return;
    try { await link.call("POST", "/jobs", { project: project.id, text: wanted.trim(), budget: budget.trim() && most > 0 ? most : null, trust, files: wish.files }); setWish({ text: "", files: [] }); } catch (error) { if (errorOf(error).code === "notAllowed") setLocked(true); else tell(error); }
  });
  const box = useRef<HTMLTextAreaElement>(null);
  /** Puts a ready-made job into the box, with the part chosen that is still to be written. */
  const take = (text: string) => {
    setWish({ ...wish, text });
    const gap = gapIn(text);
    requestAnimationFrame(() => { box.current?.focus(); if (gap) box.current?.setSelectionRange(...gap); });
  };
  /** The name behind an `@`, while it is being typed, and the files and folders that fit. */
  const [naming, setNaming] = useState<{ from: number; name: string } | null>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const look = ({ value, selectionStart, selectionEnd }: HTMLTextAreaElement) => { const next = link.demo || selectionStart !== selectionEnd ? null : mentionAt(value, selectionStart); setNaming((old) => (old?.from === next?.from && old?.name === next?.name ? old : next)); };
  useEffect(() => {
    setAt(0);
    if (!naming) return setPaths([]);
    const stop = new AbortController();
    const timer = setTimeout(() => { link.call<Found>("GET", `/projects/${project.id}/find?q=${encodeURIComponent(naming.name)}`, undefined, stop.signal).then((all) => { if (!stop.signal.aborted) setPaths(offered(naming.name, all)); }, () => {}); }, 100);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [naming, link, project.id]);
  const found = naming ? paths.filter((path) => !wish.files.includes(path)) : [];
  useEffect(() => { document.getElementById(`dev-brief-found-${at}`)?.scrollIntoView({ block: "nearest" }); }, [at]);
  const called = (path: string) => nameOf(bare(path)) + (isFolder(path) ? "/" : "");
  const sign = (path: string, size: number) => <DevIcon path={bare(path)} kind={isFolder(path) ? "folder" : "file"} size={size} />;
  /** The words keep the name of the file, so that the sentence still reads well. */
  const add = (path: string) => {
    if (!naming) return;
    const name = `${called(path)} `, end = naming.from + 1 + naming.name.length;
    setWish({ text: wish.text.slice(0, naming.from) + name + wish.text.slice(end).replace(/^ /, ""), files: [...wish.files, path] });
    setNaming(null);
    requestAnimationFrame(() => box.current?.setSelectionRange(naming.from + name.length, naming.from + name.length));
  };
  const key = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void send(); return; }
    if (!found.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setAt((at + (event.key === "ArrowDown" ? 1 : found.length - 1)) % found.length); }
    if (event.key === "Enter" || event.key === "Tab") { event.preventDefault(); add(found[Math.min(at, found.length - 1)]); }
    if (event.key === "Escape") { event.preventDefault(); setNaming(null); }
  };
  // Right under the box, before the finer points: it must never be the thing that is out of sight.
  const end = (
    <div className="dev-brief-end flex items-center gap-2">
      <label className="flex items-center gap-2 text-[12px] text-[var(--dim)]">{say.budget}<span className="flex items-center gap-1 text-white">$<input value={budget} onChange={(event) => setBudget(event.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" aria-label={`${say.budget} ($)`} className="field w-16 text-right text-[13px]" /></span></label>
      <span className="ml-auto" />
      {link.demo ? null : <Mic lang={lang} value={wish.text} onChange={(text) => setWish({ ...wish, text })} className="icon" note="border border-[var(--t3)] bg-[var(--t0)] text-white shadow-xl" />}
      <button type="submit" disabled={busy || !wanted.trim()} className="key whitespace-nowrap">{link.demo ? <Play size={13} aria-hidden /> : <Send size={13} aria-hidden />}{link.demo ? (again ? say.demoAgain : say.demoGo) : say.go}</button>
    </div>
  );
  return (
    <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="dev-brief flex flex-[1_0_auto] flex-col gap-2.5 p-3">
      <h3 className="font-semibold text-white">{link.demo ? say.demoTitle : again ? say.next : say.title}</h3>
      {locked ? <p role="alert" className="grid justify-items-start gap-2 bg-[#3b2f1d] p-2.5 text-[#ffe3a1]">{words.practice.only}<button type="button" onClick={practise} className="key"><FolderOpen size={13} aria-hidden />{words.practice.go}</button></p> : null}
      {makers && !link.demo && !isConnected(makers) && !(usual.guide && !book) ? <p className="grid justify-items-start gap-2 bg-[#3b2f1d] p-2.5 text-[#ffe3a1]">{words.makers.none}<button type="button" onClick={() => open("settings")} className="key"><Plug size={13} aria-hidden />{words.makers.go}</button></p> : null}
      {link.demo && !again ? <p className="-mt-1">{say.demo}</p> : null}
      {link.demo ? null : <DevRecipes text={wish.text} onPick={take} />}
      <div className="dev-brief-box relative flex flex-1 flex-col">
      {/* While a result waits, the box for notes has the strip already. */}
      {coder && (!book || isOver(book)) ? <div className={cn("dev-brief-whip", again && "[@media(max-height:760px)]:lg:hidden")}><DevWhip who={coder} /></div> : null}
      <textarea ref={box} data-part="brief" value={wanted} readOnly={link.demo} onChange={(event) => { setWish({ ...wish, text: event.target.value }); look(event.target); }} onSelect={(event) => look(event.currentTarget)} onBlur={() => setNaming(null)} onKeyDown={key} aria-label={say.text} placeholder={say.text} role={link.demo ? undefined : "combobox"} aria-expanded={link.demo ? undefined : found.length > 0} aria-controls={found.length ? "dev-brief-found" : undefined} aria-activedescendant={found.length ? `dev-brief-found-${at}` : undefined} className={cn("field w-full flex-1 resize-none py-2 text-[14px]", link.demo ? "min-h-[4.5rem]" : "min-h-[6.5rem] [@media(max-height:760px)]:min-h-[4.5rem]")} />
      {found.length ? (
        <ul id="dev-brief-found" role="listbox" aria-label={say.files} className="absolute inset-x-0 bottom-0 z-20 max-h-52 overflow-auto border border-[var(--t3)] bg-[var(--t0)] py-1 shadow-xl">
          {found.map((path, n) => <li key={path} id={`dev-brief-found-${n}`} role="option" aria-selected={n === at} onPointerDown={(event) => { event.preventDefault(); add(path); }} className={cn("flex min-h-6 cursor-pointer items-center gap-2 px-2 pointer-coarse:min-h-11", n === at ? "bg-[var(--t5)] text-white" : "hover:bg-[var(--t5)]")}>{sign(path, 15)}{called(path)}<span className="min-w-0 truncate text-[12px] text-[var(--dim)]">{parentOf(bare(path))}</span></li>)}
        </ul>
      ) : null}
      </div>
      {wish.files.length ? <ul className="-mt-1 flex flex-wrap gap-1">{wish.files.map((path) => <li key={path} title={path} className="flex items-center gap-1 bg-[var(--t5)] pl-1.5 text-[12px]">{sign(path, 13)}{called(path)}<button type="button" onClick={() => setWish({ ...wish, files: wish.files.filter((one) => one !== path) })} aria-label={say.dropFile(called(path))} title={say.dropFile(called(path))} className="icon size-5!"><X size={11} /></button></li>)}</ul> : null}
      {!link.demo && project.guide ? <button type="button" onClick={() => openFile(project.guide!)} className="-mt-1 justify-self-start text-left text-[12px] text-[var(--blue)] hover:underline">{say.guide(project.guide)}</button> : null}
      {end}
      {link.demo || !crew ? null : <p className="dev-brief-guess -mt-1 text-[12px] text-[var(--dim)]">{guess ? say.guess(money(guess.usual, lang), money(guess.low, lang), money(guess.high, lang), guess.jobs) : say.noGuess}{guess && budget.trim() && most > 0 && most < guess.usual ? <span className="block text-[#ffe3a1]">{say.tight}</span> : null}</p>}
      <DevTrust short name="dev-brief-trust" value={trust} words={words} onChange={setTrust} />
    </form>
  );
}
