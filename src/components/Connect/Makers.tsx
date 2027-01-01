import { useState, type FormEvent } from "react";
import { cn } from "@/lib/cn";
import { connection, listModels, type Server } from "@/team/live";
import { lesson } from "@/content/lesson";
import type { Look } from "@/content/looks";
import { MAKER, MAKERS, makerName, type Maker } from "@/team/staff";
import { Field } from "./Field";
import { KeyWay } from "./KeyWay";

const OLLAMA = "http://localhost:11434/v1";
const link = "font-semibold underline decoration-[3px] underline-offset-4 hover:no-underline";

/** A tile for every maker, to see at a glance who is connected. Pressing one opens its small form. */
export function Makers({ look, server, onChange }: { look: Look; server: Server | null | undefined; onChange: () => Promise<Server | null> }) {
  const { ui, lang } = look;
  const words = lesson(lang).makers;
  const [open, setOpen] = useState<Maker | null>(null);
  const [typed, setTyped] = useState<Partial<Record<Maker, string>>>({});
  const [other, setOther] = useState(connection.other ?? { url: "", model: "" });
  const [offered, setOffered] = useState<string[]>([]);
  const [busy, setBusy] = useState<Maker | null>(null);
  const [problem, setProblem] = useState<Partial<Record<Maker, string>>>({});
  const none = !server;
  const mine = (maker: Maker) => Boolean(maker === "other" ? connection.other : connection.keys[maker]);
  const status = (maker: Maker) => (busy === maker ? "..." : server?.makers?.[maker].live ? words.on : words.off);

  /** Asks what the address has, once there is one. */
  const lookUp = async (url: string) => {
    if (url.trim() && server?.local) setOffered(await listModels({ url: url.trim(), model: "" }, typed.other?.trim()));
  };
  /** Connects with what was typed, or forgets it when `on` is false. A try that fails leaves things as they were. */
  const connect = async (maker: Maker, on: boolean) => {
    // The form is switched off while it tries, which would drop the keyboard. The tile stays.
    document.getElementById(`f6-tile-${maker}`)?.focus();
    setBusy(maker);
    const before = { keys: connection.keys, other: connection.other };
    const { [maker]: _, ...others } = connection.keys;
    const key = on ? (typed[maker] ?? "").trim() : "";
    connection.keys = key ? { ...others, [maker]: key } : others;
    if (maker === "other") connection.other = on ? { url: other.url.trim(), model: other.model.trim() } : undefined;
    let now = await onChange();
    const wrong = on && !now?.makers?.[maker].live ? now?.makers?.[maker].reason ?? now?.reason ?? ui.noServer : "";
    // What worked before, or a key on the server, may still work.
    if (wrong) { Object.assign(connection, before); now = await onChange(); }
    setProblem((old) => ({ ...old, [maker]: wrong }));
    setTyped((old) => ({ ...old, [maker]: "" }));
    setBusy(null);
  };
  const submit = (maker: Maker) => (event: FormEvent) => {
    event.preventDefault();
    void connect(maker, true);
  };

  const form = (maker: Maker) => {
    const own = maker === "other";
    const name = makerName(maker, lang);
    const blocked = own && server?.local === false;
    const off = none || blocked || busy !== null;
    const ready = own ? other.url.trim() && other.model.trim() : typed[maker]?.trim();
    const key = <Field onBlur={own ? () => void lookUp(other.url) : undefined} label={own ? words.optionalKey : words.key(name)} type="password" value={typed[maker] ?? ""} disabled={off} autoFocus={!own} onChange={(event) => setTyped({ ...typed, [maker]: event.target.value })} placeholder={MAKER[maker].key} />;
    return (
      <form id={`f6-maker-${maker}`} key={maker} aria-label={name} onSubmit={submit(maker)} className="makers-form grid max-w-[60rem] content-start gap-3 border-[3px] border-[var(--ink)] bg-[var(--wall)] p-4">
        {own ? (
          <>
            {blocked ? <p className="font-semibold">{words.onlyLocal}</p> : null}
            <Field label={words.address} type="url" required autoFocus value={other.url} disabled={off} onChange={(event) => { setOther({ ...other, url: event.target.value }); setOffered([]); }} onBlur={() => void lookUp(other.url)} placeholder={OLLAMA} />
            <p className="-mt-1 text-base [overflow-wrap:anywhere]">{words.ollama} <button type="button" disabled={off} onClick={() => { setOther({ ...other, url: OLLAMA }); void lookUp(OLLAMA); }} className={link}>{words.fillOllama}</button></p>
            <Field label={words.model} required value={other.model} disabled={off} onChange={(event) => setOther({ ...other, model: event.target.value })} placeholder="llama3.2" />
            {offered.length ? (
              <div role="group" aria-label={words.installed} className="makers-models flex flex-wrap items-center gap-2 text-base">
                <span className="basis-full">{words.installed}</span>
                {offered.slice(0, 12).map((name) => <button key={name} type="button" aria-pressed={other.model === name} disabled={off} onClick={() => setOther({ ...other, model: name })} className={cn("max-w-full border-2 border-[var(--ink)] px-2 py-0.5 font-semibold [overflow-wrap:anywhere]", other.model === name ? "bg-[var(--ink)] text-white" : "bg-white text-[var(--ink)]")}>{name}</button>)}
              </div>
            ) : null}
          </>
        ) : null}
        {key}
        <div className="makers-buttons flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="submit" aria-label={`${ui.connectIt} ${name}`} disabled={off || !ready} className="f6-key px-5 py-1 disabled:pointer-events-none disabled:opacity-50">{ui.connectIt}</button>
          {mine(maker) ? <button type="button" aria-label={`${ui.forget} ${name}`} disabled={busy !== null} onClick={() => void connect(maker, false)} className={link}>{ui.forget}</button> : null}
          <p role="status" className="min-w-0 font-semibold [overflow-wrap:anywhere]">{busy === maker ? "..." : problem[maker] || (server?.makers?.[maker].live ? `${words.on}${mine(maker) ? "" : `, ${words.server}`}` : words.off)}</p>
        </div>
      </form>
    );
  };

  return (
    <div className="makers grid gap-2.5">
      <p className="font-semibold">{words.pick}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {MAKERS.map((maker) => {
          const live = server?.makers?.[maker].live;
          return (
            <li key={maker} className="grid">
              <button id={`f6-tile-${maker}`} type="button" aria-expanded={open === maker} aria-controls={open === maker ? `f6-maker-${maker}` : undefined} onClick={() => setOpen(open === maker ? null : maker)}
                className={cn("grid content-start gap-1 border-[3px] border-[var(--ink)] p-2.5 text-left text-[var(--ink)]", open === maker ? "bg-[var(--wall)] shadow-[inset_0_0_0_3px_var(--ink)]" : "bg-white hover:bg-[var(--wall)]")}>
                <span className="f6-big text-2xl">{makerName(maker, lang)}{MAKER[maker].by ? <span className="ml-1.5 font-sans text-sm">{MAKER[maker].by}</span> : null}</span>
                <span className="flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap"><i aria-hidden className={cn("size-3 shrink-0 border-2 border-[var(--ink)]", live && "bg-[#2f9e5b]")} />{status(maker)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {open ? <div className="makers-open grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">{form(open)}<KeyWay maker={open} lang={lang} none={none} /></div> : null}
    </div>
  );
}
