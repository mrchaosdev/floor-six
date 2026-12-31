import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Check, List, Plug, Plus, TriangleAlert, Unplug, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DevWords } from "@/content/dev";
import { errorOf, type Link } from "@/dev/client";
import { money, useOnce } from "@/dev/desk";
import { modelOf, rowOf, type MakersDesk, type Row } from "@/dev/makers";
import type { KeyPlace, OwnModel, Tried } from "@/dev/wire";
import type { Lang } from "@/team/jobs";
import { shortName } from "@/team/cost";

type Props = { words: DevWords; lang: Lang; link: Link; desk: MakersDesk };
type Said = { text: string; detail?: string | null } | null;
/** Of Claude, for trying the connection: the cheapest one. */
const CHEAP = "claude-haiku-5-5";
/** Addresses that are known to speak this way, so that nobody has to look them up. */
const KNOWN = [["OpenAI", "https://api.openai.com/v1"], ["Gemini", "https://generativelanguage.googleapis.com/v1beta/openai"], ["DeepSeek", "https://api.deepseek.com"], ["GLM", "https://open.bigmodel.cn/api/paas/v4"]] as const;

/** Where the agents get their thoughts from: Claude, an address of your own, or both. Also shown before a project is open, so everything comes in from outside. */
export function DevMakers({ words, lang, link, desk }: Props) {
  const { makers: say } = words;
  const { makers } = desk;
  if (!makers) return null;
  if (makers.script) return <p className="dev-makers-script max-w-[75ch]">{link.demo ? <>{say.demo} <a href={`https://github.com/mrchaosdev/floor-six/blob/main/docs/${lang === "vi" ? "cai-3am" : "3am"}.md`} target="_blank" rel="noreferrer" className="text-[var(--blue)] underline">{say.install}</a></> : say.script}</p>;
  return (
    <div className="dev-makers grid gap-x-8 gap-y-6 xl:grid-cols-[minmax(15rem,1fr)_minmax(0,2.2fr)]">
      <Claude {...{ words, lang, link, desk }} />
      <Own key={makers.own?.address ?? ""} {...{ words, lang, link, desk }} />
    </div>
  );
}

function useSaid(words: DevWords) {
  const [said, setSaid] = useState<Said>(null);
  const [busy, once] = useOnce();
  /** Runs one thing at a time and says here what went wrong with it. */
  const run = (work: () => Promise<void>) => void once(async () => { setSaid(null); try { await work(); } catch (problem) { const { code, detail, message } = errorOf(problem); const known = words.makers.errors[code]; setSaid({ text: known ?? words.errors[code][0], detail: detail ?? (known ? null : message) }); } });
  const alert = said ? <p role="alert" className="flex gap-2 text-[var(--red)]"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{said.text}{said.detail ? <span className="block text-[12px] text-[var(--dim)]">{said.detail}</span> : null}</span></p> : null;
  return { busy, run, alert };
}

const Title = ({ name, on, what }: { name: string; on: boolean; what: string }): ReactNode => <h3 className="flex flex-wrap items-center gap-x-2 text-[14px] font-semibold text-white"><span aria-hidden className={cn("size-2 rounded-full", on ? "bg-[var(--green)]" : "bg-[var(--t2)]")} />{name}<span className={cn("text-[12px] font-normal", on ? "text-[var(--green)]" : "text-[var(--dim)]")}>{what}</span></h3>;

function Keep({ words, safe, keep, onKeep }: { words: DevWords; safe: string | null; keep: boolean; onKeep: (keep: boolean) => void }) {
  const { makers: say } = words;
  return safe ? <div className="dev-makers-keep"><label className="flex items-start gap-2"><input type="checkbox" checked={keep} onChange={(event) => onKeep(event.target.checked)} className="mt-0.5 accent-[var(--sun)]" /><span>{say.keep(safe)}</span></label>{keep && /windows/i.test(safe) ? <p className="mt-1 text-[12px] text-[#ffe3a1]">{say.keepRisk}</p> : null}</div> : <p className="text-[12px] text-[var(--dim)]">{say.noSafe}</p>;
}

/** Whether a model does what an agent needs, asked for real. */
function Try({ words, lang, link, model }: Omit<Props, "desk"> & { model: string }) {
  const { makers: say } = words;
  const [tried, setTried] = useState<Tried | null>(null);
  const { busy, run, alert } = useSaid(words);
  return (
    <span className="grid gap-1">
      <span className="flex items-center gap-2"><button type="button" disabled={busy} title={say.tryWhat} aria-label={`${say.try}: ${model}`} onClick={() => run(async () => { setTried(null); setTried(await link.call<Tried>("POST", "/makers/try", { model })); })} className="soft whitespace-nowrap">{busy ? say.trying : say.try}</button>
        {tried ? <span role="status" className={cn("flex items-center gap-1", tried.tools ? "text-[var(--green)]" : "text-[var(--sun)]")}>{tried.tools ? <Check size={13} aria-hidden /> : <TriangleAlert size={13} aria-hidden />}{tried.tools ? say.works : say.onlyTalks}{tried.spend.usd ? ` (${money(tried.spend.usd, lang)})` : ""}</span> : null}</span>
      {alert}
    </span>
  );
}

function Claude({ words, lang, link, desk }: Props) {
  const { makers: say } = words;
  const { claude, safe } = desk.makers!;
  const [key, setKey] = useState("");
  // Off to begin with: only what is in the memory of the server is out of reach for the commands of agents.
  const [keep, setKeep] = useState(claude === "safe");
  const { busy, run, alert } = useSaid(words);
  const on = claude !== "none";
  const send = (event: FormEvent) => { event.preventDefault(); if (key.trim()) run(async () => { await desk.putClaude({ key: key.trim(), keep: keep && Boolean(safe) }); setKey(""); }); };
  return (
    <form onSubmit={send} className="dev-makers-claude grid content-start gap-2.5">
      <Title name="Claude" on={on} what={on ? place(words, claude, safe) : say.off} />
      <label className="grid gap-1"><span>{say.key}</span><input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(event) => setKey(event.target.value)} placeholder={on ? say.asBefore : "sk-ant-…"} className="field code py-1.5" /></label>
      <Keep {...{ words, safe, keep }} onKeep={setKeep} />
      {alert}
      <div className="dev-makers-claude-keys flex flex-wrap items-start gap-2"><button type="submit" disabled={busy || !key.trim()} className="key"><Plug size={13} aria-hidden />{say.connect}</button>{on ? <><Try {...{ words, lang, link }} model={CHEAP} /><button type="button" disabled={busy} onClick={() => run(() => desk.drop("claude"))} className="soft ml-auto"><Unplug size={13} aria-hidden />{say.drop}</button></> : null}</div>
      <p className="text-[12px] text-[var(--dim)]">{say.claudeWhere} <a href="https://platform.claude.com/keys/api-keys" target="_blank" rel="noreferrer" className="text-[var(--blue)] underline">platform.claude.com</a></p>
    </form>
  );
}

const place = (words: DevWords, key: KeyPlace, safe: string | null) => (key === "safe" && safe ? words.makers.inSafe(safe) : key === "memory" ? words.makers.inMemory : words.makers.on);

function Own({ words, lang, link, desk }: Props) {
  const { makers: say } = words;
  const { own, safe } = desk.makers!;
  const [address, setAddress] = useState(own?.address ?? "");
  const [key, setKey] = useState("");
  const [keep, setKeep] = useState(own?.key === "safe");
  const [rows, setRows] = useState<Row[]>(() => own?.models.map(rowOf) ?? []);
  const [found, setFound] = useState<OwnModel[] | null>(null);
  const [name, setName] = useState("");
  const { busy, run, alert } = useSaid(words);
  const names = useId(), places = useId();
  const same = own?.ready && own.address === address.trim();
  // Nothing typed means "as before" at the same address, and "it needs none" at a new one.
  const given = key.trim() || (same ? null : "");
  const models = rows.map(modelOf), wrong = models.some((one) => !one);
  const saved = (row: Row) => own?.ready && own.models.some((one) => one.name === row.name);
  const add = (more: OwnModel[]) => setRows((old) => [...old, ...more.filter((one) => !old.some((row) => row.name === one.name)).map(rowOf)]);
  const look = () => run(async () => { const all = await link.call<OwnModel[]>("POST", "/makers/own/models", { address: address.trim(), key: given }); setFound(all); if (!rows.length && all.length <= 6) add(all); });
  const take = () => { const wanted = name.trim(); if (wanted) { add([found?.find((one) => one.name === wanted) ?? { name: wanted, price: null }]); setName(""); } };
  const send = (event: FormEvent) => { event.preventDefault(); if (wrong || !rows.length) return; run(async () => { await desk.putOwn({ address: address.trim(), key: given, keep: keep && Boolean(safe), models: models as OwnModel[] }); setKey(""); }); };
  const price = (row: Row, at: number, field: "input" | "output" | "cached") => <td key={field} className="py-0.5 pr-1.5"><input value={row[field]} inputMode="decimal" aria-label={`${say.prices[field]}: ${row.name}`} aria-invalid={!modelOf(row)} placeholder="?" onChange={(event) => { const value = event.target.value.replace(/[^\d.,]/g, ""); setRows((old) => old.map((one, n) => (n === at ? { ...one, [field]: value } : one))); }} className={cn("field w-full text-right", !modelOf(row) && "border-[var(--red)]")} /></td>;
  return (
    <form onSubmit={send} className="dev-makers-own grid min-w-0 content-start gap-2.5">
      <Title name={say.own} on={Boolean(own?.ready)} what={own ? (own.ready ? place(words, own.key, safe) : say.lost) : say.off} />
      <div className="dev-makers-where grid items-end gap-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
        <label className="grid gap-1"><span>{say.address}</span><input value={address} onChange={(event) => { setAddress(event.target.value); setFound(null); }} spellCheck={false} list={places} placeholder="https://api.example.com/v1" className="field code py-1.5" /><datalist id={places}>{KNOWN.map(([who, at]) => <option key={at} value={at}>{who}</option>)}</datalist></label>
        <label className="grid gap-1"><span>{say.key}</span><input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(event) => setKey(event.target.value)} placeholder={same && own.key !== "none" ? say.asBefore : say.maybe} className="field py-1.5" /></label>
        <button type="button" disabled={busy || !address.trim()} onClick={look} className="soft min-h-[33px]!"><List size={13} aria-hidden />{say.look}</button>
      </div>
      {rows.length ? (
        <table className="w-full table-fixed">
          <thead><tr className="text-left text-[12px] text-[var(--dim)] [&_th]:font-normal"><th>{say.model}</th>{(["input", "output", "cached"] as const).map((field) => <th key={field} className="w-[5.5rem] pr-2 text-right">{say.prices[field]}</th>)}<th className="w-8" /></tr></thead>
          <tbody>{rows.map((row, at) => <tr key={row.name} className="align-top"><td className="py-0.5 pr-2"><span className="flex flex-wrap items-start gap-x-3 gap-y-1"><span className="code min-w-0 truncate pt-1 text-white" title={row.name}>{shortName(row.name)}</span>{saved(row) ? <Try {...{ words, lang, link }} model={row.name} /> : null}</span></td>{(["input", "output", "cached"] as const).map((field) => price(row, at, field))}<td><button type="button" onClick={() => setRows((old) => old.filter((one) => one !== row))} aria-label={`${say.leave}: ${row.name}`} title={say.leave} className="icon mt-0.5"><X size={13} /></button></td></tr>)}</tbody>
        </table>
      ) : null}
      <div className="dev-makers-add flex gap-2"><input value={name} list={names} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); take(); } }} aria-label={say.add} placeholder={found ? say.pick(found.length) : say.type} spellCheck={false} className="field code min-w-0 flex-1" /><datalist id={names}>{found?.filter((one) => !rows.some((row) => row.name === one.name)).map((one) => <option key={one.name} value={one.name} />)}</datalist><button type="button" disabled={!name.trim()} onClick={take} className="soft"><Plus size={13} aria-hidden />{say.add}</button></div>
      {rows.length ? <p className="text-[12px] text-[var(--dim)]">{say.priceWhat}</p> : null}
      <Keep {...{ words, safe, keep }} onKeep={setKeep} />
      {alert}
      <div className="dev-makers-own-keys flex flex-wrap items-center gap-2"><button type="submit" disabled={busy || !address.trim() || !rows.length || wrong} className="key"><Plug size={13} aria-hidden />{own ? say.save : say.connect}</button>{own ? <button type="button" disabled={busy} onClick={() => run(() => desk.drop("own"))} className="soft ml-auto"><Unplug size={13} aria-hidden />{say.drop}</button> : null}</div>
      <p className="text-[12px] text-[var(--dim)]">{say.ownWhat}</p>
    </form>
  );
}
