import { useState } from "react";
import { CornerDownRight, Send, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, useOnce } from "@/dev/desk";
import { callOf, inkOf } from "@/dev/faces";
import { nameOf } from "@/dev/tree";
import { DevWhip } from "../DevWhip";
import { Mic } from "../Mic";
import type { NewNote, Note } from "@/dev/wire";

/** Sends notes to the team, and says which ones did not go. */
export function useSendNotes() {
  const { book, link, tell, setPinned } = useDesk();
  const [busy, once] = useOnce();
  return { busy, send: (notes: NewNote[]) => once(async () => {
    if (!book || !notes.length) return false;
    try { await link.call<Note[]>("POST", `/jobs/${book.job.id}/notes`, { notes }); setPinned((old) => old.filter((one) => !notes.includes(one))); return true; } catch (error) { tell(error); return false; }
  }) };
}

/** What you told the team, what came back, what is still in your pocket, and a line to say more. All of it goes out at once. */
export function DevNote() {
  const { book, words, lang, link, pinned, setPinned, showDiff, open } = useDesk();
  const { notes: say } = words;
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [sent, setSent] = useState(0);
  const { busy, send } = useSendNotes();
  if (!book?.agents.length) return null;
  const agents = book.agents.filter(({ state }) => state !== "stopped");
  const chosen = agents.find(({ id }) => id === to) ?? agents.find(({ role, state }) => role === "coder" && state !== "waiting") ?? agents[0];
  const typed = (): NewNote[] => {
    if (!text.trim() || !chosen) return [];
    const files = book.files[chosen.id];
    return [{ agent: chosen.id, paper: files ? "diff" : "plan", version: files?.version ?? book.plan?.version ?? 1, path: null, line: null, quote: null, text: text.trim() }];
  };
  const all = async () => { if (await send([...pinned, ...typed()])) { setText(""); setSent((old) => old + 1); } };
  const where = ({ path, line, agent, paper }: NewNote) => (path ? <button type="button" onClick={() => showDiff(agent, { path, line })} title={path} className="min-h-0! text-[12px] text-[var(--blue)] hover:underline">{nameOf(path)}{line ? `:${line}` : ""}</button> : paper === "diff" ? null : <button type="button" onClick={() => open("papers")} className="min-h-0! text-[12px] text-[var(--blue)] hover:underline">{say.papers[paper]}</button>);
  const who = (id: string) => <b className="font-semibold" style={{ color: inkOf(book.agents.find((one) => one.id === id)) }}>{callOf(id, book.agents)}</b>;
  const count = pinned.length + (text.trim() ? 1 : 0);
  return (
    <section aria-label={say.title} className={cn("dev-note mt-auto border-t", book.job.state !== "ready" && "sticky bottom-0 z-[1] bg-[var(--t0)]")}>
      {book.notes.length ? (
        <ul className="grid max-h-36 gap-2 overflow-y-auto px-3 pt-3">
          {book.notes.map(({ id, note, reply }) => (
            <li key={id}><p>{who(note.agent)} {where(note)} {note.text}</p><p className="flex gap-1.5 text-[12px] text-[var(--dim)]"><CornerDownRight size={12} aria-hidden className="mt-0.5 shrink-0" /><span>{reply ? <><b className="font-semibold text-[var(--t4)]">{reply.changed ? say.done : say.kept}{reply.changed ? `, ${words.plan.version(reply.version)}` : ""}.</b> {reply.text}</> : say.waiting}</span></p></li>
          ))}
        </ul>
      ) : null}
      {pinned.length ? (
        <ul aria-label={say.unsent} className="mx-3 mt-3 border border-dashed border-[var(--sun)]">
          {pinned.map((note, n) => <li key={n} className="flex items-start gap-1 py-1 pr-0.5 pl-2"><span className="min-w-0 flex-1">{who(note.agent)} {where(note)} {note.text}</span><button type="button" onClick={() => setPinned((old) => old.filter((one) => one !== note))} title={say.drop} aria-label={`${say.drop}: ${note.text}`} className="icon size-5!"><X size={12} /></button></li>)}
        </ul>
      ) : null}
      <form onSubmit={(event) => { event.preventDefault(); void all(); }} className="dev-note-new p-3">
        {chosen ? <DevWhip who={chosen} sent={sent} /> : null}
        <div className="dev-note-line flex items-center gap-1.5 border border-[var(--t2)] bg-[var(--t1)] p-1.5">
        <select value={chosen?.id ?? ""} onChange={(event) => setTo(event.target.value)} aria-label={say.to} className="field max-w-24 font-semibold" style={{ color: inkOf(chosen) }}>{agents.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select>
        <input value={text} onChange={(event) => setText(event.target.value)} aria-label={say.text} placeholder={say.text} className="field flex-1" />
        {link.demo ? null : <Mic lang={lang} value={text} onChange={setText} className="icon" note="border border-[var(--t3)] bg-[var(--t0)] text-white shadow-xl" />}
        <button type="submit" disabled={!count || busy} title={say.send} aria-label={pinned.length ? say.sendAll(count) : say.send} className={pinned.length ? "key px-2" : "icon"}><Send size={14} aria-hidden />{pinned.length ? count : null}</button>
        </div>
      </form>
    </section>
  );
}
