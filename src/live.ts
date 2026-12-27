import { MODELS, type Meter, type Use } from "./cost";
import type { Crew, Verdict } from "./crew";
import type { Final, Job } from "./jobs";
import { MAKERS, names, type Maker, type Tier } from "./staff";
import { isColor, readPartial, type Draft, type Output } from "./outputs";

const URL = "/api/floor-six";

/** One of your own APIs, for Tí and the others to read. */
export type Source = { name: string; url: string; about: string; header?: string; secret?: string };
/** What you typed into the form. It lives in this tab only, and goes along with every request to your own server. */
export const connection: { keys: Partial<Record<Maker, string>>; sources: Source[] } = { keys: {}, sources: [] };

export type Server = { live: boolean; reason?: string; local: boolean; sources: string[]; makers?: Record<Maker, { live: boolean; reason?: string }>; models?: Record<Maker, Record<Tier, string>> };
/** Who can be put to work. */
export const connected = (server: Server | null | undefined): Maker[] => MAKERS.filter((maker) => server?.makers?.[maker].live);

/** Is there a server behind the page, and which makers can it reach? */
export async function liveReady(): Promise<Server | null> {
  try {
    const response = await fetch(URL, Object.keys(connection.keys).length ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "ready", keys: connection.keys }) } : { headers: { accept: "application/json" } });
    // On a static host this address answers with the page itself.
    if (!response.headers.get("content-type")?.includes("application/json")) return null;
    const answer = (await response.json()) as Server & { error?: string };
    return answer.error ? { live: false, reason: answer.error, local: false, sources: [] } : answer;
  } catch {
    return null;
  }
}

/** Reads one source once, so you know it works before a job needs it. */
export async function trySource(source: Source): Promise<{ sample?: string; error?: string }> {
  try {
    const response = await fetch(URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "source", sources: [source] }) });
    if (!response.headers.get("content-type")?.includes("application/json")) return { error: "There is no server behind this page." };
    return (await response.json()) as { sample?: string; error?: string };
  } catch {
    return { error: "The server did not answer." };
  }
}

type Event<T> = { text?: string; reset?: true; step?: string; done?: T; error?: string; use?: { call: string; uses: Use[] } };

/** One question to the server. The answer arrives as lines of JSON: drafts first, then the result. */
async function ask<T>(body: Record<string, unknown>, signal: AbortSignal, meter: Meter, onDraft?: (text: string) => void, onStep?: (command: string) => void): Promise<T> {
  const response = await fetch(URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, keys: body.maker ? { [body.maker as Maker]: connection.keys[body.maker as Maker] } : undefined, sources: connection.sources, names: names() }), signal });
  if (!response.ok || !response.body) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? `The server answered ${response.status}.`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  let draft = "";
  for (;;) {
    const { value, done } = await reader.read();
    rest += value ?? "";
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      if (!line) continue;
      const event = JSON.parse(line) as Event<T>;
      if (event.use) meter(event.use.call, event.use.uses);
      if (event.error) throw new Error(event.error);
      if (event.reset) draft = "";
      if (event.step) onStep?.(event.step);
      if (event.text) { draft += event.text; onDraft?.(draft); }
      if (event.done !== undefined) return event.done;
    }
    if (done) throw new Error("The answer stopped halfway.");
  }
}

/** Real agents: every part is its own fresh request, with everything it needs written on its slip. */
export const liveCrew: Crew = {
  live: true,
  plan: (text, lang, { tier, maker, mayAsk }, signal, meter) => ask<Job | { question: string }>({ step: "plan", ask: text, lang, tier, maker, mayAsk }, signal, meter),
  async make({ job, task, tier, maker, inputs, previous, note }, desk, signal, meter) {
    for (const { file } of inputs) desk.step(`read ${file}`);
    desk.step(`${previous ? "edit" : "write"} ${task.file} --model ${MODELS[maker][tier]}`);
    const output = await ask<Output>({ step: "make", ask: job.ask, task, tier, maker, inputs, previous, note }, signal, meter, (text) => {
      const draft = readPartial(text);
      if (draft) desk.draft({ ...draft, type: task.type } as Draft);
    }, desk.step);
    if (output.type === "poster" && !isColor(output.background)) output.background = "#f2b33d";
    if (output.type === "page" && !isColor(output.color)) output.color = "#3f4fb8";
    return output;
  },
  check: ({ job, task, tier, maker, inputs, wishes }, output, signal, meter) => ask<Verdict>({ step: "check", ask: job.ask, task, tier, maker, inputs, wishes, output }, signal, meter),
  merge: (job, parts, { tier, maker, known, note }, draft, signal, meter) => ask<Final>({ step: "merge", ask: job.ask, assumed: job.assumed, parts, tier, maker, known, note }, signal, meter, (text) => {
    const half = readPartial(text);
    if (half) draft({ ...half, type: "final" } as Draft);
  }),
  checkFinal: (job, parts, output, { tier, maker, known }, signal, meter) => ask<Verdict>({ step: "final", ask: job.ask, assumed: job.assumed, parts, output, tier, maker, known }, signal, meter),
  hear: (text, job, outputs, { tier, maker, started }, signal, meter) => ask({ step: "hear", text, ask: job.ask, tasks: job.tasks, outputs, tier, maker, started }, signal, meter),
};
