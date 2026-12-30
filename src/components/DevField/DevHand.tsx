import { useEffect, useRef, useState } from "react";
import { GitCompare, House, Send, Square, X, Zap } from "lucide-react";
import { money, useDesk } from "@/dev/desk";
import { faceOf, inkOf } from "@/dev/faces";
import { isOver, openAsks } from "@/dev/store";
import type { Agent, Mate, Skill } from "@/dev/wire";
import { useSettings } from "@/dev/settings";
import { shortName } from "@/team/cost";
import { DevAllow } from "../DevAllow";
import { useSendNotes } from "../DevNote/DevNote";
import { Portrait } from "../Portrait";
import { DevGear } from "./DevGear";
import { DevName } from "./DevName";

type Props = {
  agent: Agent; mate: Mate | undefined; /** Everything that can be carried. */ skills: Skill[]; top: number; /** Whether the job still goes on for them. */ going: boolean; working: boolean; /** Why they cannot be sent home now. */ stays: string | null;
  onWhip: () => void; onStop: () => void; onFire: () => void; onTold: () => void; onCheer: (text: string) => void; onClose: (back: boolean) => void;
};

/** Everything about one agent, next to their row: what they ask, what they carry, which model thinks for them, a word to them, the whip. */
export function DevHand({ agent, mate, skills, top, going, working, stays, onWhip, onStop, onFire, onTold, onCheer, onClose }: Props) {
  const { book, words, lang, link, showDiff, crew: { crew } } = useDesk();
  const { agents: say, scene, notes, crew: own } = words;
  const { fun } = useSettings();
  const [text, setText] = useState("");
  const { busy, send } = useSendNotes();
  const box = useRef<HTMLElement>(null);
  const shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    const away = (event: PointerEvent) => { if (event.target instanceof Element && !event.target.closest(".dev-hand, .dev-field-rows, .dev-shed, dialog")) shut.current(false); };
    // The button that was pressed may be gone by now, and the keyboard with it.
    const leave = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector("dialog[open]")) shut.current(true); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", leave);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", leave); };
  }, [agent.id]);
  const files = book?.files[agent.id];
  const asks = book ? openAsks(book).filter((one) => one.agent === agent.id) : [];
  const tell = async () => { if (text.trim() && await send([{ agent: agent.id, paper: files ? "diff" : "plan", version: files?.version ?? book?.plan?.version ?? 1, path: null, line: null, quote: null, text: text.trim() }])) setText(""); };
  const running = Boolean(book && !isOver(book) && !["ready", "planning", "approval"].includes(book.job.state));
  return (
    <section ref={box} tabIndex={-1} role="dialog" aria-label={agent.name} style={{ top }} className="dev-hand absolute z-30 grid max-h-[calc(100dvh/var(--zoom)-9rem)] gap-3 overflow-y-auto border border-[#8a5c38] bg-[var(--t0)] p-3 shadow-xl outline-none max-lg:inset-x-2 lg:left-[calc(100%+6px)] lg:w-[23rem]">
      <div className="dev-hand-who flex items-start gap-2.5">
        <Portrait id={faceOf(agent)} size={2} off={agent.state === "stopped"} />
        <div className="dev-hand-about min-w-0 flex-1">
          <p className="flex items-baseline gap-1.5">{mate ? <DevName mate={mate} /> : <b className="text-[15px] font-semibold" style={{ color: inkOf(agent) }}>{agent.name}</b>}<span>{say.roles[agent.role]}</span></p>
          {working ? <p className="truncate text-[12px] text-[var(--dim)]">{shortName(agent.model)}, {money(agent.spend.usd, lang)}</p> : null}
        </div>
        <button type="button" onClick={() => onClose(true)} title={words.dismiss} aria-label={words.dismiss} className="icon -mt-1 -mr-1"><X size={14} /></button>
      </div>
      {asks.map((asked) => <DevAllow key={asked.id} asked={asked} />)}
      <div className="dev-hand-keys flex flex-wrap gap-2 *:flex-auto *:whitespace-nowrap">
        {files?.files.length ? <button type="button" onClick={() => { showDiff(agent.id); onClose(false); }} className="soft"><GitCompare size={13} aria-hidden />{say.changes(agent.name)}</button> : null}
        {agent.state === "stopped" || !fun ? null : <button type="button" onClick={onWhip} title={scene.play} className="soft"><Zap size={13} aria-hidden className="text-[var(--sun)]" />{scene.whip}</button>}
        {mate?.role === "coder" ? <button type="button" disabled={stays !== null} title={stays ?? undefined} onClick={onFire} className="soft hover:text-[var(--red)]!"><House size={13} aria-hidden />{own.fire}</button> : null}
        {going && agent.role !== "lead" ? <button type="button" onClick={onStop} className="soft hover:text-[var(--red)]!"><Square size={11} fill="currentColor" aria-hidden />{say.stopAll}</button> : null}
      </div>
      {mate?.role === "coder" && stays ? <p className="text-[12px] text-[var(--sun)]">{stays}</p> : null}
      {going ? <form onSubmit={(event) => { event.preventDefault(); void tell(); }} className="dev-hand-say flex gap-1.5"><input value={text} onChange={(event) => setText(event.target.value)} aria-label={scene.tell(agent.name)} placeholder={scene.tell(agent.name)} className="field flex-1" /><button type="submit" disabled={busy || !text.trim()} title={notes.send} aria-label={notes.send} className="icon"><Send size={14} /></button></form> : null}
      {mate && crew ? (
        <div className="dev-hand-gear grid gap-3 border-t pt-3">
          <DevGear mate={mate} skills={skills} onTold={onTold} onCheer={onCheer} />
          {link.demo ? <p className="text-[12px] text-[var(--dim)]">{own.demo}</p> : running ? <p className="text-[12px] text-[var(--sun)]">{own.later}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
