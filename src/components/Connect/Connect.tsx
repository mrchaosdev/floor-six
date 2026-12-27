import { useState, type FormEvent } from "react";
import { connected, connection, trySource, type Server, type Source } from "@/team/live";
import { lesson } from "@/content/lesson";
import type { Look } from "@/content/looks";
import { Field } from "./Field";
import { Makers } from "./Makers";

/** Your own key and your own data. Both stay in this tab and go to your own server, nowhere else. */
export function Connect({ look, server, onChange }: { look: Look; server: Server | null | undefined; onChange: () => Promise<Server | null> }) {
  const { ui } = look;
  const words = lesson(look.lang).makers;
  const [sources, setSources] = useState<Source[]>(connection.sources);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<{ sample?: string; error?: string } | null>(null);
  const none = !server;
  // With only an address of your own there may be no bill and no company at the other end.
  const only = connected(server).join() === "other";
  const here = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(connection.other?.url ?? "");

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
    <section id="api" className="connect scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--soft)] px-5 py-16 sm:px-8 lg:py-24">
      <h2 className="f6-big text-[clamp(2.8rem,6vw,6rem)]">{ui.apiTitle}</h2>
      <p className="mt-4 max-w-[54ch] text-xl">{ui.apiIntro}</p>
      {none && server !== undefined ? <p className="mt-6 max-w-[60ch] border-[3px] border-[var(--ink)] bg-[var(--wall)] p-4 font-semibold">{ui.noServer}</p> : null}
      <div className="connect-body mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-[1fr_1.4fr]">
        <div className="connect-makers grid content-start gap-6">
          <Makers look={look} server={server} onChange={onChange} />
          <p className="max-w-[50ch] text-base">{ui.keyHint} {words.reads}</p>
          {server?.live ? <p className="font-semibold">{only ? (here ? words.connectedHere : words.connectedOwn) : ui.connected}</p> : null}
        </div>
        <div className="connect-data">
          <h3 className="f6-big text-4xl">{ui.dataTitle}</h3>
          <p className="mt-2 max-w-[58ch]">{ui.dataIntro}</p>
          {sources.length || server?.sources.length ? (
            <ul className="mt-5 border-t-2 border-[var(--ink)]">
              {server?.sources.map((name) => <li key={name} className="border-b-2 border-[var(--ink)]/30 py-2 font-semibold">{name} (server.ts)</li>)}
              {sources.map((source) => <li key={source.name} className="flex items-baseline gap-4 border-b-2 border-[var(--ink)]/30 py-2"><b className="font-semibold">{source.name}</b><span className="min-w-0 truncate">{source.about}</span><button type="button" onClick={() => keep(sources.filter((item) => item !== source))} className="ml-auto font-semibold underline decoration-2 underline-offset-4">{ui.remove}</button></li>)}
            </ul>
          ) : null}
          {server && !server.local ? <p className="mt-5 font-semibold">{ui.notLocal}</p> : (
            <form onSubmit={(event) => void add(event)} className="connect-form mt-6 grid gap-4 sm:grid-cols-2">
              <Field label={ui.name} name="name" required maxLength={40} disabled={none} placeholder="orders" />
              <Field label={ui.about} name="about" required maxLength={200} disabled={none} placeholder={ui.aboutHint} />
              <div className="connect-address sm:col-span-2"><Field label={ui.url} name="url" type="url" required disabled={none} placeholder="https://example.com/api/orders?search={q}" /></div>
              <Field label={ui.header} name="header" disabled={none} pattern="[A-Za-z0-9\-]+" placeholder="Authorization" />
              <Field label={ui.secret} name="secret" type="password" disabled={none} placeholder="Bearer ..." />
              <button type="submit" disabled={none || asking} className="f6-key plain justify-self-start px-5 py-1.5 disabled:pointer-events-none disabled:opacity-50">{asking ? ui.testing : ui.add}</button>
            </form>
          )}
          <div role="status" className="connect-answer mt-4">{answer?.error ? <p className="font-semibold">{answer.error}</p> : answer?.sample !== undefined ? <><p className="font-semibold">{ui.answers}</p><pre className="mt-1 max-h-40 overflow-auto bg-[var(--t0)] p-3 font-[M_PLUS_1_Code] text-[15px] whitespace-pre-wrap text-white [overflow-wrap:anywhere]">{answer.sample}</pre></> : null}</div>
        </div>
      </div>
    </section>
  );
}
