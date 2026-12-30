import { useEffect, useMemo, useRef, useState } from "react";
import { Check, LoaderCircle, Square, WandSparkles, X } from "lucide-react";
import { errorOf } from "@/dev/client";
import { lineTall, money, useDesk } from "@/dev/desk";
import { diffOf } from "@/dev/diff";
import { addAside, withLines, type Lines } from "@/dev/inline";
import type { ChangedLines, ChangeLines } from "@/dev/wire";
import { DevLines } from "../DevDiff/DevLines";
import { wantsSide } from "../DevDiff/side";

type Props = {
  path: string; lines: Lines;
  /** What stands in the editor right now. */
  now: () => string;
  /** Puts the new lines there. False when somebody wrote there in the meantime. */
  onTake: (next: string) => boolean;
  onClose: () => void;
};

/** One wish for the chosen lines. A model answers, you see what would be different, and only you put it into the file. */
export function DevInline({ path, lines, now, onTake, onClose }: Props) {
  const { link, project, words, lang } = useDesk();
  const { inline: say } = words;
  const [wish, setWish] = useState(link.demo ? say.demoWish : "");
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<(ChangedLines & { before: string }) | null>(null);
  const [wrong, setWrong] = useState("");
  const stop = useRef<AbortController | null>(null);
  const field = useRef<HTMLTextAreaElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { field.current?.focus(); return () => stop.current?.abort(); }, []);
  const halt = () => { stop.current?.abort(); setBusy(false); field.current?.focus(); };
  const send = async () => {
    if (!wish.trim() || busy) return;
    const mine = new AbortController(), before = now();
    stop.current = mine;
    setBusy(true); setWrong(""); setGot(null);
    try {
      const answer = await link.call<ChangedLines>("POST", `/projects/${project.id}/change`, { path, text: before, from: lines.from, to: lines.to, wish: wish.trim() } satisfies ChangeLines, mine.signal);
      addAside(answer.spend.usd);
      if (!mine.signal.aborted) setGot({ ...answer, before });
    } catch (error) {
      if (mine.signal.aborted) return;
      const { code } = errorOf(error);
      setWrong(code === "notAllowed" ? say.notHere : code === "tooLarge" ? say.tooLong : words.errors[code].join(" "));
    }
    if (!mine.signal.aborted) setBusy(false);
  };
  const after = got?.text == null ? null : withLines(got.before, lines, got.text);
  const file = useMemo(() => (got && after !== null ? diffOf(path, got.before, after) : null), [path, got, after]);
  const take = () => { if (got?.text != null && !onTake(got.text)) setWrong(say.moved); };
  const rows = file ? file.hunks.reduce((sum, hunk) => sum + hunk.lines.length + 1, 0) : 0;
  return (
    <section aria-label={say.title} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); if (busy) halt(); else onClose(); } }} className="dev-inline flex max-h-[60%] flex-none flex-col border-t-2 border-[var(--sun)] bg-[var(--t1)]">
      <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="dev-inline-ask flex flex-none items-center gap-2 px-3 py-2 max-sm:flex-wrap">
        <span className="flex flex-none items-center gap-1.5 whitespace-nowrap text-white"><WandSparkles size={14} aria-hidden className="text-[var(--sun)]" />{say.lines(lines.from, lines.to)}</span>
        <textarea ref={field} rows={1} value={wish} onChange={(event) => setWish(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} aria-label={say.wish} placeholder={say.wish} className="field max-h-24 min-w-0 flex-1 resize-none [field-sizing:content] max-sm:basis-full" />
        {/* Two buttons and not one that changes: a click on "stop" would end on a button that sends. */}
        {busy ? <button key="stop" type="button" onClick={halt} className="soft"><Square size={10} fill="currentColor" aria-hidden />{say.stop}</button> : <button key="ask" type="submit" disabled={!wish.trim()} className={file ? "soft" : "key"}>{got ? say.again : say.ask}</button>}
        {file && !busy ? <button type="button" onClick={take} className="key"><Check size={13} aria-hidden />{say.take}</button> : null}
        <button type="button" onClick={onClose} title={say.leave} aria-label={say.leave} className="icon"><X size={14} /></button>
      </form>
      <p role="status" className="flex min-h-5 flex-none items-center gap-1.5 px-3 pb-1.5 text-[12px] text-[var(--dim)]">
        {busy ? <><LoaderCircle size={12} aria-hidden className="turn" />{say.busy}</> : wrong ? <span className="text-[#ffb3ad]">{wrong}</span> : !got ? (link.demo ? say.demo : say.how) : <>{got.text === null ? <span className="text-white">{got.said || say.nothing}</span> : file ? say.look : say.same}<span className="ml-auto whitespace-nowrap">{got.model} · {money(got.spend.usd, lang)}</span></>}
      </p>
      {file ? <div className="dev-inline-diff flex min-h-0 flex-col border-t" style={{ height: rows * lineTall() + 2 }}><DevLines file={file} side={wantsSide()} label={words.diff.lines(path)} box={box} /></div> : null}
    </section>
  );
}
