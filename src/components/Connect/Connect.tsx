import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { connected, connection, trySource, type Server, type Source } from "@/team/live";
import { lesson } from "@/content/lesson";
import { Words } from "../Word";
import type { Look } from "@/content/looks";
import { capWords } from "@/content/cap";
import type { Director, View } from "@/team/director";
import { Cap } from "../Cap";
import { Field } from "./Field";
import { Makers } from "./Makers";
import { Prices } from "./Prices";

/** Your own key and your own data. Both stay in this tab and go to your own server, nowhere else. */
export function Connect({ look, server, onChange, director, view }: { director: Director; view: View; look: Look; server: Server | null | undefined; onChange: () => Promise<Server | null> }) {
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
    <section id="api" className="connect bg-[var(--soft)] px-5 py-6 sm:px-8 lg:py-8">
      <h1 tabIndex={-1} className="f6-big text-[clamp(2.6rem,4vw,4rem)] outline-none">{ui.apiTitle}</h1>
      <p className="mt-2 max-w-[80ch]"><Words lang={look.lang}>{ui.apiIntro}</Words></p>
      {none && server !== undefined ? <p className="mt-4 w-fit max-w-full border-[3px] border-[var(--ink)] bg-[var(--wall)] px-4 py-2.5 font-semibold">{ui.noServer}</p> : null}
      <div className="connect-body mt-5 grid gap-x-12 gap-y-6">
        <div className="connect-makers grid content-start gap-4">
          <Makers look={look} server={server} onChange={onChange} />
          <p className="max-w-[80ch] text-[15px]"><Words lang={look.lang}>{`${ui.keyHint} ${words.reads}`}</Words></p>
          {server?.live ? <p className="font-semibold">{only ? (here ? words.connectedHere : words.connectedOwn) : ui.connected}</p> : null}
        </div>
        <section aria-labelledby="connect-cap-title" className="connect-cap grid gap-1 border-[3px] border-[var(--ink)] p-4">
          <h2 id="connect-cap-title" className="f6-big text-2xl">{capWords(look.lang).title}</h2>
          <Cap director={director} view={view} />
          <p className="max-w-[80ch] text-[15px]">{capWords(look.lang).note}</p>
        </section>
        <div className="connect-data">
          <details open={sources.length > 0 || undefined} className="group border-[3px] border-[var(--ink)]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 px-4 py-3 hover:bg-[var(--wall)] [&::-webkit-details-marker]:hidden">
            <span><span role="heading" aria-level={2} className="f6-big block text-2xl">{ui.dataTitle}</span><span className="mt-1 block leading-snug">{ui.dataIntro}</span></span>
            <Plus aria-hidden className="shrink-0 transition-transform group-open:rotate-45" />
          </summary>
          <div className="connect-fold px-4 pb-4">
          {sources.length || server?.sources.length ? (
            <ul className="mt-5 border-t-2 border-[var(--ink)]">
              {server?.sources.map((name) => <li key={name} className="border-b-2 border-[var(--ink)]/30 py-2 font-semibold">{name} (server.ts)</li>)}
              {sources.map((source) => <li key={source.name} className="flex items-baseline gap-4 border-b-2 border-[var(--ink)]/30 py-2"><b className="font-semibold">{source.name}</b><span className="min-w-0 truncate">{source.about}</span><button type="button" onClick={() => keep(sources.filter((item) => item !== source))} className="ml-auto font-semibold underline decoration-2 underline-offset-4">{ui.remove}</button></li>)}
            </ul>
          ) : null}
          {server && !server.local ? <p className="mt-5 font-semibold">{ui.notLocal}</p> : (
            <form onSubmit={(event) => void add(event)} className="connect-form mt-2 grid gap-4 sm:grid-cols-2">
              <Field label={ui.name} name="name" required maxLength={40} disabled={none} placeholder="orders" />
              <Field label={ui.about} name="about" required maxLength={200} disabled={none} placeholder={ui.aboutHint} />
              <div className="connect-address sm:col-span-2"><Field label={ui.url} name="url" type="url" required disabled={none} placeholder="https://example.com/api/orders?search={q}" /></div>
              <Field label={ui.header} name="header" disabled={none} pattern="[A-Za-z0-9\-]+" placeholder="Authorization" />
              <Field label={ui.secret} name="secret" type="password" disabled={none} placeholder="Bearer ..." />
              <button type="submit" disabled={none || asking} className="f6-key plain justify-self-start px-5 py-1.5 disabled:pointer-events-none disabled:opacity-50">{asking ? ui.testing : ui.add}</button>
            </form>
          )}
          <div role="status" className="connect-answer">{answer?.error ? <p className="font-semibold">{answer.error}</p> : answer?.sample !== undefined ? <><p className="font-semibold">{ui.answers}</p><pre className="mt-1 max-h-40 overflow-auto bg-[var(--t0)] p-3 font-[M_PLUS_1_Code] text-[15px] whitespace-pre-wrap text-white [overflow-wrap:anywhere]">{answer.sample}</pre></> : null}</div>
          </div>
          </details>
        </div>
      </div>
      <Prices look={look} />
    </section>
  );
}
