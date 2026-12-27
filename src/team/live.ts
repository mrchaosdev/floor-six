import { MODELS, type Meter, type Use } from "./cost";
import type { Crew, Verdict } from "./crew";
import type { Final, Job, Lang } from "./jobs";
import { MAKERS, names, type Maker, type Tier } from "./staff";
import { isColor, readPartial, type Draft, type Output } from "./outputs";
import { Trouble, type Hint } from "./trouble";

const URL = "/api/floor-six";
/** The server puts its problems in the language you are reading. */
const at = (lang: Lang) => (lang === "vi" ? `${URL}?lang=vi` : URL);
/** The server says something every 15 seconds. After this long without a word the line is dead. */
const SILENCE = 45_000;

/** One of your own APIs, for Tí and the others to read. */
export type Source = { name: string; url: string; about: string; header?: string; secret?: string };
/** Any API that talks like OpenAI, for the maker called “other”. Its key sits with the other keys. */
export type Other = { url: string; model: string };
/** What you typed into the form. It lives in this tab only, and goes along with every request to your own server. */
export const connection: { keys: Partial<Record<Maker, string>>; other?: Other; sources: Source[] } = { keys: {}, sources: [] };

export type Server = { live: boolean; reason?: string; local: boolean; sources: string[]; makers?: Record<Maker, { live: boolean; reason?: string }>; models?: Record<Maker, Record<Tier, string>> };
/** Who can be put to work. */
export const connected = (server: Server | null | undefined): Maker[] => MAKERS.filter((maker) => server?.makers?.[maker].live);

/** Is there a server behind the page, and which makers can it reach? */
export async function liveReady(lang: Lang = "en"): Promise<Server | null> {
  try {
    const response = await fetch(at(lang), Object.keys(connection.keys).length || connection.other ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "ready", keys: connection.keys, other: connection.other }) } : { headers: { accept: "application/json" } });
    // On a static host this address answers with the page itself.
    if (!response.headers.get("content-type")?.includes("application/json")) return null;
    const answer = (await response.json()) as Server & { error?: string };
    return answer.error ? { live: false, reason: answer.error, local: false, sources: [] } : answer;
  } catch {
    return null;
  }
}

/** The models at an address of your own, to pick from. Empty when it cannot say. */
export async function listModels(other: Other, key?: string): Promise<string[]> {
  try {
    const response = await fetch(URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "models", other, keys: { other: key || undefined } }) });
    return ((await response.json()) as { models?: string[] }).models ?? [];
  } catch {
    return [];
  }
}

/** Reads one source once, so you know it works before a job needs it. */
export async function trySource(source: Source, lang: Lang = "en"): Promise<{ sample?: string; error?: string }> {
  try {
    const response = await fetch(at(lang), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "source", sources: [source] }) });
    if (!response.headers.get("content-type")?.includes("application/json")) return { error: lang === "vi" ? "Trang này không có máy chủ phía sau." : "There is no server behind this page." };
    return (await response.json()) as { sample?: string; error?: string };
  } catch {
    return { error: lang === "vi" ? "Máy chủ không trả lời." : "The server did not answer." };
  }
}

type Event<T> = Hint & { text?: string; reset?: true; step?: string; done?: T; error?: string; use?: { call: string; uses: Use[] } };

const troubleOf = ({ error = "", again, all, down, wait }: Event<unknown>) => new Trouble(error, { again, all, down, wait });

/** One question to the server. The answer arrives as lines of JSON: drafts first, then the result. Whatever goes wrong comes out as Trouble. */
async function ask<T>(lang: Lang, body: Record<string, unknown>, signal: AbortSignal, meter: Meter, onDraft?: (text: string) => void, onStep?: (command: string) => void): Promise<T> {
  const silent = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const heard = () => { clearTimeout(timer); timer = setTimeout(() => silent.abort(), SILENCE); };
  try {
    heard();
    const response = await fetch(at(lang), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, keys: body.maker ? { [body.maker as Maker]: connection.keys[body.maker as Maker] } : undefined, other: body.maker === "other" ? connection.other : undefined, sources: connection.sources, names: names() }), signal: AbortSignal.any([signal, silent.signal]) });
    if (!response.ok || !response.body) {
      const said = (await response.json().catch(() => null)) as Event<T> | null;
      const { status } = response;
      throw troubleOf({ error: lang === "vi" ? `Máy chủ trả lời ${status}.` : `The server answered ${status}.`, all: true, again: status >= 500 || status === 429, ...said });
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    let draft = "";
    for (;;) {
      const { value, done } = await reader.read();
      heard();
      rest += value ?? "";
      const lines = rest.split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line) as Event<T>;
        if (event.use) meter(event.use.call, event.use.uses);
        if (event.error) throw troubleOf(event);
        if (event.reset) draft = "";
        if (event.step) onStep?.(event.step);
        if (event.text) { draft += event.text; onDraft?.(draft); }
        if (event.done !== undefined) return event.done;
      }
      if (done) throw new Error("The answer stopped halfway.");
    }
  } catch (error) {
    if (error instanceof Trouble || signal.aborted) throw error;
    // No network, no server, or a line that went dead halfway.
    throw new Trouble(lang === "vi" ? "Mất kết nối với máy chủ của trang." : "Lost the connection to this page’s server.", { again: true, all: true });
  } finally {
    clearTimeout(timer);
  }
}

/** Real agents: every part is its own fresh request, with everything it needs written on its slip. */
export const liveCrew: Crew = {
  live: true,
  plan: (text, lang, { tier, maker, mayAsk }, signal, meter) => ask<Job | { question: string }>(lang, { step: "plan", ask: text, lang, tier, maker, mayAsk }, signal, meter),
  async make({ job, task, tier, maker, inputs, previous, note }, desk, signal, meter) {
    for (const { file } of inputs) desk.step(`read ${file}`);
    desk.step(`${previous ? "edit" : "write"} ${task.file} --model ${MODELS[maker][tier]}`);
    const output = await ask<Output>(job.lang, { step: "make", ask: job.ask, task, tier, maker, inputs, previous, note }, signal, meter, (text) => {
      const draft = readPartial(text);
      if (draft) desk.draft({ ...draft, type: task.type } as Draft);
    }, desk.step);
    if (output.type === "poster" && !isColor(output.background)) output.background = "#f2b33d";
    if (output.type === "page" && !isColor(output.color)) output.color = "#3f4fb8";
    return output;
  },
  check: ({ job, task, tier, maker, inputs, wishes }, output, signal, meter) => ask<Verdict>(job.lang, { step: "check", ask: job.ask, task, tier, maker, inputs, wishes, output }, signal, meter),
  merge: (job, parts, { tier, maker, known, note }, draft, signal, meter) => ask<Final>(job.lang, { step: "merge", ask: job.ask, assumed: job.assumed, parts, tier, maker, known, note }, signal, meter, (text) => {
    const half = readPartial(text);
    if (half) draft({ ...half, type: "final" } as Draft);
  }),
  checkFinal: (job, parts, output, { tier, maker, known }, signal, meter) => ask<Verdict>(job.lang, { step: "final", ask: job.ask, assumed: job.assumed, parts, output, tier, maker, known }, signal, meter),
  hear: (text, job, outputs, { tier, maker, started }, signal, meter) => ask(job.lang, { step: "hear", text, ask: job.ask, tasks: job.tasks, outputs, tier, maker, started }, signal, meter),
};
