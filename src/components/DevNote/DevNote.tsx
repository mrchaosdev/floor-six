import { useState } from "react";
import { CornerDownRight, Send } from "lucide-react";
import { useDesk } from "@/dev/desk";
import { inkOf } from "@/dev/faces";
import type { NewNote, Note } from "@/dev/wire";

/** What you told the team, what came back, and a line to say more. */
export function DevNote() {
  const { book, words, link, tell } = useDesk();
  const { notes: say } = words;
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  if (!book?.agents.length) return null;
  const agents = book.agents.filter(({ state }) => state !== "stopped");
  const chosen = agents.find(({ id }) => id === to) ?? agents.find(({ role, state }) => role === "coder" && state !== "waiting") ?? agents[0];
  const send = async () => {
    if (!text.trim() || !chosen) return;
    const files = book.files[chosen.id];
    const note: NewNote = { agent: chosen.id, paper: files ? "diff" : "plan", version: files?.version ?? book.plan?.version ?? 1, path: null, line: null, quote: null, text: text.trim() };
    try { await link.call<Note[]>("POST", `/jobs/${book.job.id}/notes`, { notes: [note] }); setText(""); } catch (error) { tell(error); }
  };
  return (
    <section aria-label={say.title} className="dev-note mt-auto border-t">
      {book.notes.length ? (
        <ul className="grid gap-2 px-3 pt-3">
          {book.notes.map(({ id, note, reply }) => {
            const agent = book.agents.find((one) => one.id === note.agent);
            return <li key={id}><p><b className="font-semibold" style={{ color: inkOf(agent) }}>{agent?.name ?? note.agent}</b> {note.text}</p><p className="flex gap-1.5 text-[12px] text-[var(--dim)]"><CornerDownRight size={12} aria-hidden className="mt-0.5 shrink-0" /><span>{reply ? <><b className="font-semibold text-[var(--t4)]">{reply.changed ? say.done : say.kept}.</b> {reply.text}</> : say.waiting}</span></p></li>;
          })}
        </ul>
      ) : null}
      <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="dev-note-new flex items-center gap-1.5 p-3">
        <select value={chosen?.id ?? ""} onChange={(event) => setTo(event.target.value)} aria-label={say.to} className="field max-w-24 font-semibold" style={{ color: inkOf(chosen) }}>{agents.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select>
        <input value={text} onChange={(event) => setText(event.target.value)} aria-label={say.text} placeholder={say.text} className="field flex-1" />
        <button type="submit" disabled={!text.trim()} title={say.send} aria-label={say.send} className="icon"><Send size={14} /></button>
      </form>
    </section>
  );
}
