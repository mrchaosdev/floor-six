import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { errorOf, type DevError } from "@/dev/client";
import { useDesk, useOnce } from "@/dev/desk";
import type { OutsideSkills, OutsideTool, OutsideTools } from "@/dev/wire";

const NEW: OutsideTool = { name: "", command: "", hands: [], on: false };
type Tried = { at: number; skills: OutsideSkills["skills"] } | { at: number; wrong: DevError };

/** Programs of the person that the team may use in this project, over MCP. None is on until somebody turns it on. */
export function DevOutside() {
  const { words: { outside: say, settings: { on, off, rules: { save } }, errors }, link, project, tell } = useDesk();
  const [kept, setKept] = useState<OutsideTool[] | null>(null);
  const [now, setNow] = useState<OutsideTool[]>([]);
  const [wrong, setWrong] = useState<DevError | null>(null);
  const [tried, setTried] = useState<Tried | null>(null);
  const [done, setDone] = useState(false);
  const [busy, once] = useOnce();
  const at = `/projects/${project.id}/outside`;
  useEffect(() => {
    let here = true;
    link.call<OutsideTools>("GET", at).then(({ tools }) => { if (here) { setKept(tools); setNow(tools); } }, (error) => { if (here) setWrong(errorOf(error)); });
    return () => { here = false; };
  }, [link, at]);
  const write = (n: number, change: Partial<OutsideTool>) => { setNow((old) => old.map((one, at) => (at === n ? { ...one, ...change } : one))); setDone(false); if (!("on" in change)) setTried(null); };
  const keep = () => once(async () => {
    try { await link.call<void>("PUT", at, { tools: now } satisfies OutsideTools); const { tools } = await link.call<OutsideTools>("GET", at); setKept(tools); setNow(tools); setDone(true); } catch (error) { tell(error); }
  });
  const look = (n: number) => once(async () => {
    setTried(null);
    try { setTried({ at: n, skills: (await link.call<OutsideSkills>("POST", `${at}/try`, now[n])).skills }); } catch (error) { setTried({ at: n, wrong: errorOf(error) }); }
  });
  if (wrong) return <p role="alert" className="text-[#ffe3a1]">{errors[wrong.code][0]} <span className="text-[var(--dim)]">{wrong.message}</span></p>;
  if (!kept) return null;
  const changed = JSON.stringify(kept) !== JSON.stringify(now);
  return (
    <form className="dev-outside @container grid gap-3" onSubmit={(event) => { event.preventDefault(); void keep(); }}>
      <p className="text-[12px] text-[var(--dim)]">{say.what}</p>
      {now.length ? <ul className="grid gap-3">{now.map((one, n) => (
        <li key={n} className="grid gap-2 border border-[var(--t5)] p-3">
          <div className="dev-outside-one grid items-end gap-2 @2xl:grid-cols-[9rem_minmax(0,2fr)_minmax(0,1fr)_auto]">
            <label className="grid gap-1"><span>{say.name}</span><input required value={one.name} maxLength={24} pattern="[a-zA-Z0-9\-]+" title={say.nameWhat} onChange={(event) => write(n, { name: event.target.value })} placeholder="github" spellCheck={false} className="field code w-full" /></label>
            <label className="grid gap-1"><span>{say.command}</span><input required value={one.command} onChange={(event) => write(n, { command: event.target.value })} placeholder="npx -y @modelcontextprotocol/server-memory" spellCheck={false} className="field code w-full" /></label>
            <label className="grid gap-1" title={say.handsWhat}><span>{say.hands}</span><input value={one.hands.join(" ")} onChange={(event) => write(n, { hands: event.target.value.split(/[\s,]/) })} onBlur={() => one.hands.includes("") && write(n, { hands: one.hands.filter(Boolean) })} placeholder="GITHUB_TOKEN" spellCheck={false} className="field code w-full" /></label>
            <span className="flex items-center gap-2">
              <span role="group" aria-label={one.name || say.name} className="inline-flex border border-[var(--t2)]">{([false, true] as const).map((to) => <button key={String(to)} type="button" aria-pressed={one.on === to} onClick={() => write(n, { on: to })} className={cn("px-3 py-1 pointer-coarse:min-h-11", one.on === to ? "bg-[var(--sun)] font-semibold text-[#14182f]" : "hover:bg-[var(--t5)]")}>{to ? on : off}</button>)}</span>
              <button type="button" disabled={busy || !one.command.trim() || !one.name.trim()} onClick={() => void look(n)} title={say.tryWhat} className="soft">{say.try}</button>
              <button type="button" onClick={() => { setNow((old) => old.filter((_, at) => at !== n)); setTried(null); setDone(false); }} aria-label={`${say.drop}: ${one.name}`} title={say.drop} className="icon"><Trash2 size={13} /></button>
            </span>
          </div>
          {tried?.at !== n ? null : "wrong" in tried ? <p role="alert" className="text-[#ffe3a1]">{tried.wrong.message}{tried.wrong.detail ? <code className="code mt-1 block max-h-28 overflow-auto text-[12px] break-words whitespace-pre-wrap text-[var(--dim)]">{tried.wrong.detail}</code> : null}</p> : (
            <div role="status" className="dev-outside-skills grid gap-1"><p className="text-[var(--green)]">{say.can(tried.skills.length)}</p><ul className="grid max-h-40 gap-x-6 gap-y-0.5 overflow-auto @2xl:grid-cols-2">{tried.skills.map(({ name, about }) => <li key={name} title={about} className="truncate"><code className="code text-[12px] text-white">{name}</code> <span className="text-[12px] text-[var(--dim)]">{about}</span></li>)}</ul></div>
          )}
        </li>
      ))}</ul> : null}
      <div className="dev-outside-end flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setNow([...now, NEW]); setDone(false); }} className="soft"><Plus size={13} aria-hidden />{say.add}</button>
        {now.length || changed ? <button type="submit" disabled={!changed || busy} className="key">{save}</button> : null}
        <span role="status" className="text-[12px] text-[var(--dim)]">{done && !changed ? say.saved : now.length ? say.how : ""}</span>
      </div>
    </form>
  );
}
