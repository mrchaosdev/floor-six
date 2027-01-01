import { MODELS, type Meter, type Use } from "./cost";
import type { Crew, Verdict } from "./crew";
import type { Final, Job, Lang } from "./jobs";
import { at, connection, signed } from "./live";
import { names, owns, type Maker } from "./staff";
import { isColor, readPartial, type Draft, type Output } from "./outputs";
import { Trouble, type Hint } from "./trouble";

/** The server says something every 15 seconds. After this long without a word the line is dead. */
const SILENCE = 45_000;

type Event<T> = Hint & { text?: string; reset?: true; step?: string; done?: T; error?: string; use?: { call: string; uses: Use[] } };

const troubleOf = ({ error = "", again, all, down, size, wait }: Event<unknown>) => new Trouble(error, { again, all, down, size, wait });

/** One question to the server. The answer arrives as lines of JSON: drafts first, then the result. Whatever goes wrong comes out as Trouble. */
async function ask<T>(lang: Lang, body: Record<string, unknown>, signal: AbortSignal, meter: Meter, onDraft?: (text: string) => void, onStep?: (command: string) => void): Promise<T> {
  const silent = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const heard = () => { clearTimeout(timer); timer = setTimeout(() => silent.abort(), SILENCE); };
  try {
    heard();
    const response = await fetch(at(lang), { method: "POST", headers: signed({ "content-type": "application/json" }), body: JSON.stringify({ ...body, keys: body.maker ? { [body.maker as Maker]: connection.keys[body.maker as Maker] } : undefined, other: body.maker === "other" ? connection.other : undefined, sources: [...connection.files, ...connection.sources], names: names(), extra: owns() }), signal: AbortSignal.any([signal, silent.signal]) });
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
export const realCrew: Crew = {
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
