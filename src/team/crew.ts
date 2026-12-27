import type { Final, Job, Lang, Scripted, ScriptedJob, Task } from "./jobs";
import { scriptedJob } from "./jobs";
import { guess, type Meter } from "./cost";
import { mentioned, named, type Model } from "./staff";
import type { Draft, Output } from "./outputs";
import { readPartial } from "./outputs";
import { WORDS } from "../content/words";
import { noGoal, placeholder, placeholderFinal } from "./own";
import { kindOfAsk } from "./library/match";
import { isWork, revise, swapIn, swapOf, type Swap } from "./revise";

export type Brief = Model & {
  job: Job; task: Task;
  /** Finished work of the agents this one waited for. */
  inputs: { file: string; output: Output }[];
  /** Set when there is a version to change, with what to change about it. */
  previous?: Output; note?: string;
  /** Everything you asked for along the way, so the checker does not undo it. */
  wishes: string[];
};
export type Desk = { step: (command: string) => void; draft: (draft: Draft) => void; progress: (done: number) => void };
export type Heard = { kind: "change"; task: string; note: string } | { kind: "answer"; text: string;
  /** Something to remember with the request, because nobody here can do it. */
  keep?: string } | { kind: "job" } | { kind: "split"; /** The request with the change in it. Without it the change is put behind the old one. */ ask?: string; say?: string;
  /** The same split with the change in it, when you made the split yourself. */
  job?: Job };
/** `seen` says what was looked at, so “good” never covers more than it should. */
export type Verdict = { problem: string | null; seen: string };
export type Parts = { file: string; output: Output }[];

/**
 * Whoever does the thinking. The office only asks these six things and shows what comes back,
 * so to use your own agents, write one of these and pass it to `director.setCrew`.
 * Tell `meter` what every call used, and it shows up on the bill.
 */
export type Crew = {
  live: boolean;
  /** Split a request into parts, or ask one question first when the answer would change them. */
  plan: (ask: string, lang: Lang, how: Model & { mayAsk: boolean }, signal: AbortSignal, meter: Meter) => Promise<Job | { question: string }>;
  /** Hand back a job from before the page closed, so it can go on where it was. */
  resume?: (job: Job) => void;
  /** Do one part, or change it. Report commands and half-finished work as you go. */
  make: (brief: Brief, desk: Desk, signal: AbortSignal, meter: Meter) => Promise<Output>;
  /** Hold one part against its goal and what it was made from. */
  check: (brief: Brief, output: Output, signal: AbortSignal, meter: Meter) => Promise<Verdict>;
  /** Put the parts together. `known` lists what the checker never got fixed. */
  merge: (job: Job, parts: Parts, how: Model & { known: string[]; note?: string }, draft: Desk["draft"], signal: AbortSignal, meter: Meter) => Promise<Final>;
  /** Hold the result against the parts, with fresh eyes. */
  checkFinal: (job: Job, parts: Parts, final: Final, how: Model & { known: string[] }, signal: AbortSignal, meter: Meter) => Promise<Verdict>;
  /** Work out what a message in the middle of a job means. */
  hear: (text: string, job: Job, outputs: Record<string, Output>, how: Model & { started: boolean; done?: boolean }, signal: AbortSignal, meter: Meter) => Promise<Heard>;
};

const COLORS: [RegExp, string][] = [
  [/\b(dark )?blue\b|xanh dương|xanh da trời|xanh nước/i, "#2f55c4"], [/\bgreen\b|xanh lá|xanh lục/i, "#2f9d5c"], [/\bred\b|màu đỏ|đỏ/i, "#d0372f"],
  [/\bpink\b|hồng/i, "#f49ab5"], [/\bpurple\b|tím/i, "#7a4cc2"], [/\byellow\b|màu vàng|vàng/i, "#f7d23e"], [/\borange\b|màu cam/i, "#ee7d2b"],
  [/\bblack\b|màu đen/i, "#1c1e2c"], [/\bwhite\b|màu trắng/i, "#ffffff"], [/màu xanh/i, "#2f55c4"],
];
const KINDS: Record<Output["type"], RegExp> = {
  poster: /poster|áp phích/i, page: /\b(page|site|website|form)\b|trang/i, chart: /chart|graph|biểu đồ/i,
  text: /\b(note|letter|email|report|text|write-up|summary)\b|\bthư\b|email|báo cáo|bài viết|tóm tắt/i, table: /table|numbers|bảng|số liệu/i, floor: /desk|bàn làm việc|chỗ ngồi/i, final: /\b(result|cover)\b|bản tổng hợp/i,
};
const TWEAK = /^(?:đổi|thay|sửa|tăng|giảm|thêm|bớt|bỏ|cho thêm|còn|chỉ|doi|sua|tang|giam|them|bot|change|swap|replace|add|remove|raise|lower|only|instead|make (?:it|the|this|that|them))(?![\p{L}])/iu;

/** The few changes the script knows how to make. */
function edit(output: Output, note: string): Output | null {
  const color = COLORS.find(([words]) => words.test(note))?.[1];
  if (color && output.type === "poster") return { ...output, background: color };
  if (color && output.type === "page") return { ...output, color };
  if (/\b(short|shorter|cut)\b|ngắn/i.test(note) && output.type === "text") return { ...output, body: output.body.split(/\n\n/)[0] };
  const swap = swapOf(note);
  return swap && swapAll(output, swap);
}
/** These are not words: what they say has a meaning to the page. */
const FIXED = ["id", "type", "picture", "who", "file", "needs", "tier", "steps", "seconds", "background", "color"];
function swapAll<V>(value: V, swap: Swap): V | null {
  let hit = false;
  const walk = (it: unknown): unknown => {
    if (typeof it === "string") { const next = swapIn(it, swap); hit ||= next !== null; return next ?? it; }
    if (Array.isArray(it)) return it.map(walk);
    if (it && typeof it === "object") return Object.fromEntries(Object.entries(it).map(([key, item]) => [key, FIXED.includes(key) ? item : walk(item)]));
    return it;
  };
  const next = walk(value) as V;
  return hit ? next : null;
}

/** Said once, at the end. */
const PREPARED = { vi: "Nội dung này được soạn sẵn làm ví dụ, không có AI nào viết.", en: "This is an example prepared beforehand. No AI wrote it." };

/** The sample jobs, played at office speed. No model, no network. */
export function scriptCrew(sleep: (seconds: number) => Promise<void>, clock: () => number, samples: () => ScriptedJob[]): Crew {
  const scripts = new Map<string, Scripted>();
  let final: ScriptedJob["final"];
  /** Made from the request itself, so a changed request makes it anew. */
  let worked = false;
  type Made = Awaited<ReturnType<typeof scriptedJob>> & { worked?: boolean };
  let made: Made | null = null;
  /** The same job with a word changed all over, for when it is asked for again. */
  let remade: Made | null = null;
  /** Parts of a plan the visitor made have no script, so they get a stand-in. */
  const script = (job: Job, task: Task) => scripts.get(task.id) ?? placeholder(job, task);
  const type = async (output: Output, seconds: number, steps: string[], desk: Desk) => {
    const text = JSON.stringify(output);
    const begin = clock();
    let step = 0;
    for (let t = 0; t < 1; t = (clock() - begin) / seconds) {
      if (step < steps.length && t >= step / steps.length) desk.step(steps[step++]);
      desk.progress(t);
      // Reading comes first; the paper fills up in the rest of the time.
      const written = Math.max(0, (t - 0.2) / 0.8);
      const draft = written ? readPartial(text.slice(0, Math.ceil(text.length * written))) : null;
      if (draft?.type === output.type) desk.draft(draft as Draft);
      await sleep(0);
    }
    while (step < steps.length) desk.step(steps[step++]);
    return output;
  };
  return {
    live: false,
    async plan(ask, lang, { tier, maker }, signal, meter) {
      const again: Made | null = remade?.ask === ask ? remade : null;
      remade = null;
      const job: Made = again ?? named(await scriptedJob(ask, lang, samples()));
      // Fetching the examples takes a moment, and another job may have come in since.
      if (signal.aborted) return job;
      final = job.final;
      // It goes along with the job, for when that is picked up again after the page closed.
      worked = job.worked = !again && !samples().some((sample) => sample.ask.toLowerCase() === ask.toLowerCase());
      made = job;
      scripts.clear();
      for (const task of job.tasks) scripts.set(task.id, task);
      meter("0", guess({ tier, maker }, ask, job.tasks.map(({ who, title, goal, file, needs, brief }) => ({ who, title, goal, file, needs, brief })), 1500));
      return job;
    },
    resume(job) {
      const whole = job as Made;
      remade = null;
      scripts.clear();
      made = null;
      worked = false;
      // Your own split never had a script.
      if (!whole.final || !whole.tasks.every((task) => task.output && Array.isArray(task.steps) && task.seconds > 0)) return;
      final = whole.final;
      made = whole;
      worked = whole.worked === true;
      for (const task of whole.tasks) scripts.set(task.id, task);
    },
    async make({ job, task, tier, maker, inputs, previous, note }, desk, _signal, meter) {
      const bill = (output: Output) => { meter("0", guess({ tier, maker }, { ask: job.ask, title: task.title, goal: task.goal, inputs, previous, note }, output)); return output; };
      const part = script(job, task);
      const { slip } = part;
      if (!previous) return bill(await type(slip ? JSON.parse(JSON.stringify(part.output).replaceAll(slip.right, () => slip.wrong)) : part.output, part.seconds, part.steps, desk));
      const fixed = slip && note === slip.note ? (JSON.parse(JSON.stringify(previous).replaceAll(slip.wrong, () => slip.right)) as Output) : edit(previous, note ?? "") ?? previous;
      return bill(await type(fixed, 3, [`open ${task.file}`, `edit ${task.file}`, `write ${task.file}`], desk));
    },
    async check({ job, task, tier, maker, inputs, wishes }, output, _signal, meter) {
      const vi = job.lang === "vi";
      await sleep(1.7);
      meter("0", guess({ tier, maker }, { ask: job.ask, title: task.title, goal: task.goal, inputs, wishes, output }, { seen: "", problem: task.goal }));
      if (!task.goal) return { problem: noGoal(job.lang, task), seen: "" };
      const { slip } = script(job, task);
      const from = task.needs.map((id) => job.tasks.find((other) => other.id === id)!.file).join(vi ? " và " : " and ");
      const seen = task.needs.length ? (vi ? `mọi con số, so với ${from}` : `every number, against ${from}`) : vi ? "mọi con số, ngày và tên" : "every number, date and name";
      if (!slip || !JSON.stringify(output).includes(slip.wrong)) return { problem: null, seen };
      const word = slip.wrong.split(/[ ,"]/)[0].toLowerCase();
      return { seen, problem: word && wishes.some((wish) => wish.toLowerCase().includes(word)) ? null : slip.note };
    },
    async merge(job, parts, { tier, maker, known, note }, draft, _signal, meter) {
      const base = job.tasks.every((task) => scripts.has(task.id)) ? final : placeholderFinal(job);
      const output = { ...base, summary: `${base.summary}\n\n${PREPARED[job.lang]}`, review: [...known, ...base.review] };
      meter("0", guess({ tier, maker }, { ask: job.ask, parts, known, note }, output));
      return (await type(output, 4, [], { step: () => {}, progress: () => {}, draft })) as Final;
    },
    async checkFinal(job, parts, output, { tier, maker, known }, _signal, meter) {
      await sleep(1.9);
      meter("0", guess({ tier, maker }, { ask: job.ask, parts, known, output }, { seen: "", problem: null }));
      return { problem: null, seen: job.lang === "vi" ? `đủ ${parts.length}/${parts.length} phần, không sót` : `${parts.length} of ${parts.length} parts are in, nothing lost` };
    },
    async hear(text, job, outputs, { tier, maker, started, done }, _signal, meter) {
      meter("0", guess({ tier, maker }, { ask: job.ask, text, outputs, parts: job.tasks.map(({ title, file }) => ({ title, file })) }, { kind: "change", note: text }));
      const kind = kindOfAsk(text);
      // “Add a barbecue to the party” names a kind of job without being one.
      const other = samples().some((sample) => sample.ask.toLowerCase() === text.toLowerCase()) || (kind !== null && !TWEAK.test(text.trim()));
      const { cannot, later, anew } = WORDS[job.lang];
      const again = (ask: string, more?: { job: Job }): Heard => ({ kind: "split", ask, say: anew(ask.split("\n", 1)[0]), ...more });
      const busy = started && !done;
      const swap = swapOf(text);
      const scripted = job.tasks.every((task) => scripts.has(task.id));
      const next = other ? null : revise(job.ask, text);
      if (next && worked && scripted) return again(next.ask);
      if (!scripted) {
        // Your own split: the change goes into the request and into every part that says the same.
        const all = next?.swap ?? swap;
        const mine = (all && swapAll(job, all)) ?? (next && { ...job, ask: next.ask });
        if (mine && !other) return again(mine.ask, { job: mine });
      }
      const of = (task: Task) => outputs[task.id] ?? script(job, task).output;
      const able = other && !swap ? [] : job.tasks.filter((task) => edit(of(task), text));
      const called = mentioned(text).map(({ id }) => id);
      const meant = job.tasks.filter((task) => called.includes(task.who) || text.includes(task.file) || KINDS[task.type].test(text));
      const task = meant.find((item) => able.includes(item)) ?? (meant.length && !swap ? undefined : able[0]);
      if (task && swap && !meant.length && scripted && made && !COLORS.some(([words]) => words.test(swap.to))) {
        const whole = swapAll(made, swap);
        if (whole) {
          // The slip was about the old word, so it may no longer be one.
          whole.tasks = whole.tasks.map((it) => (it.slip && (it.slip.wrong === it.slip.right || swapIn(it.slip.wrong, { from: swap.to, to: "" }) !== null) ? { ...it, slip: undefined } : it));
          whole.ask = [whole.ask, ...job.ask.split("\n").slice(1)].join("\n");
          remade = whole;
          return again(whole.ask);
        }
      }
      if (task) return { kind: "change", task: task.id, note: text };
      // Unfinished work is never dropped for something new. A finished result is kept in the list, so there it is safe.
      if (other || (!TWEAK.test(text.trim()) && isWork(text))) return busy ? { kind: "answer", text: later, keep: text } : { kind: "job" };
      return { kind: "answer", text: cannot, keep: text };
    },
  };
}
