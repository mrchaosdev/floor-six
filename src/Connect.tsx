import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { connection, trySource, type Server, type Source } from "./live";
import { lesson } from "./lesson";
import type { Look } from "./looks";
import { MAKER, MAKERS, type Maker } from "./staff";

const Field = ({ label, ...rest }: { label: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="block min-w-0 font-semibold">{label}<input autoComplete="off" spellCheck={false} {...rest} className="mt-1 block w-full border-[3px] border-[var(--ink)] bg-white px-3 py-2 font-normal text-[#26283a] placeholder:text-[#5d6078] disabled:bg-[#e4e4ea]" /></label>
);

/** Your own key and your own data. Both stay in this tab and go to your own server, nowhere else. */
export function Connect({ look, server, onChange }: { look: Look; server: Server | null | undefined; onChange: () => Promise<Server | null> }) {
  const { ui } = look;
  const words = lesson(look.lang).makers;
  const [typed, setTyped] = useState<Partial<Record<Maker, string>>>({});
  const [busy, setBusy] = useState<Maker | null>(null);
  const [problem, setProblem] = useState<Partial<Record<Maker, string>>>({});
  const [sources, setSources] = useState<Source[]>(connection.sources);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<{ sample?: string; error?: string } | null>(null);
  const none = !server;

  const connect = async (maker: Maker, value: string) => {
    setBusy(maker);
    const { [maker]: _, ...others } = connection.keys;
    connection.keys = value ? { ...others, [maker]: value } : others;
    let now = await onChange();
    const wrong = value && !now?.makers?.[maker].live ? now?.makers?.[maker].reason ?? now?.reason ?? ui.noServer : "";
    // A key on the server may still work.
    if (wrong) { connection.keys = others; now = await onChange(); }
    setProblem((old) => ({ ...old, [maker]: wrong }));
    setTyped((old) => ({ ...old, [maker]: "" }));
    setBusy(null);
  };
  const keep = (list: Source[]) => { connection.sources = list; setSources(list); };
  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const read = (name: string) => String(new FormData(form).get(name) ?? "").trim();
    const source: Source = { name: read("name"), url: read("url"), about: read("about"), header: read("header") || undefined, secret: read("secret") || undefined };
    setAsking(true);
    setAnswer(null);
    const result = await trySource(source, look.lang);
    setAsking(false);
    setAnswer(result);
    if (!result.error) { keep([...sources.filter((item) => item.name !== source.name), source]); form.reset(); }
  };

  return (
    <section id="api" className="scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-16 sm:px-8 lg:py-24">
      <h2 className="f6-big text-[clamp(2.8rem,6vw,6rem)]">{ui.apiTitle}</h2>
      <p className="mt-4 max-w-[54ch] text-xl">{ui.apiIntro}</p>
      {none && server !== undefined ? <p className="mt-6 max-w-[60ch] border-[3px] border-[var(--ink)] bg-[var(--wall)] p-4 font-semibold">{ui.noServer}</p> : null}
      <div className="mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-[1fr_1.4fr]">
        <div className="grid content-start gap-6">
          {MAKERS.map((maker) => {
            const { name, key } = MAKER[maker];
            const value = typed[maker] ?? "";
            const live = server?.makers?.[maker].live;
            const mine = Boolean(connection.keys[maker]);
            return (
              <form key={maker} onSubmit={(event) => { event.preventDefault(); if (value.trim()) void connect(maker, value.trim()); }} className="border-b-2 border-[var(--ink)]/30 pb-5">
                <Field label={words.key(name)} type="password" value={value} disabled={none || busy !== null} onChange={(event) => setTyped({ ...typed, [maker]: event.target.value })} placeholder={key} />
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button type="submit" aria-label={`${ui.connectIt} ${name}`} disabled={none || busy !== null || !value.trim()} className="f6-key px-5 py-1 disabled:pointer-events-none disabled:opacity-50">{ui.connectIt}</button>
                  {mine ? <button type="button" aria-label={`${ui.forget} ${name}`} disabled={busy !== null} onClick={() => void connect(maker, "")} className="font-semibold underline decoration-[3px] underline-offset-4 hover:no-underline">{ui.forget}</button> : null}
                  <p role="status" className="min-w-0 font-semibold">{busy === maker ? "..." : problem[maker] || (live ? `${words.on}${mine ? "" : `, ${words.server}`}` : words.off)}</p>
                </div>
              </form>
            );
          })}
          <p className="max-w-[50ch] text-base">{ui.keyHint} {words.reads}</p>
          {server?.live ? <p className="font-semibold">{ui.connected}</p> : null}
        </div>
        <div>
          <h3 className="f6-big text-4xl">{ui.dataTitle}</h3>
          <p className="mt-2 max-w-[58ch]">{ui.dataIntro}</p>
          {sources.length || server?.sources.length ? (
            <ul className="mt-5 border-t-2 border-[var(--ink)]">
              {server?.sources.map((name) => <li key={name} className="border-b-2 border-[var(--ink)]/30 py-2 font-semibold">{name} (server.ts)</li>)}
              {sources.map((source) => <li key={source.name} className="flex items-baseline gap-4 border-b-2 border-[var(--ink)]/30 py-2"><b className="font-semibold">{source.name}</b><span className="min-w-0 truncate">{source.about}</span><button type="button" onClick={() => keep(sources.filter((item) => item !== source))} className="ml-auto font-semibold underline decoration-2 underline-offset-4">{ui.remove}</button></li>)}
            </ul>
          ) : null}
          {server && !server.local ? <p className="mt-5 font-semibold">{ui.notLocal}</p> : (
            <form onSubmit={(event) => void add(event)} className="mt-6 grid gap-4 sm:grid-cols-2">
              <Field label={ui.name} name="name" required maxLength={40} disabled={none} placeholder="orders" />
              <Field label={ui.about} name="about" required maxLength={200} disabled={none} placeholder={ui.aboutHint} />
              <div className="sm:col-span-2"><Field label={ui.url} name="url" type="url" required disabled={none} placeholder="https://example.com/api/orders?search={q}" /></div>
              <Field label={ui.header} name="header" disabled={none} pattern="[A-Za-z0-9\-]+" placeholder="Authorization" />
              <Field label={ui.secret} name="secret" type="password" disabled={none} placeholder="Bearer ..." />
              <button type="submit" disabled={none || asking} className="f6-key plain justify-self-start px-5 py-1.5 disabled:pointer-events-none disabled:opacity-50">{asking ? ui.testing : ui.add}</button>
            </form>
          )}
          <div role="status" className="mt-4">{answer?.error ? <p className="font-semibold">{answer.error}</p> : answer?.sample !== undefined ? <><p className="font-semibold">{ui.answers}</p><pre className="mt-1 max-h-40 overflow-auto bg-[var(--t0)] p-3 font-[M_PLUS_1_Code] text-[15px] whitespace-pre-wrap text-white [overflow-wrap:anywhere]">{answer.sample}</pre></> : null}</div>
        </div>
      </div>
    </section>
  );
}
