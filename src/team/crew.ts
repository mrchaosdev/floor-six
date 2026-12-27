import type { Final, Job, Lang, Scripted, ScriptedJob, Task } from "./jobs";
import { scriptedJob } from "./jobs";
import { guess, type Meter } from "./cost";
import { mentioned, named, type Model } from "./staff";
import type { Draft, Output } from "./outputs";
import { readPartial } from "./outputs";
import { WORDS } from "../content/words";
import { noGoal, placeholder, placeholderFinal } from "./own";
import { kindOfAsk } from "./library/match";
import { revise } from "./revise";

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
  keep?: string } | { kind: "job" } | { kind: "split"; /** The request with the change in it. Without it the change is put behind the old one. */ ask?: string; say?: string };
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
  /** Do one part, or change it. Report commands and half-finished work as you go. */
  make: (brief: Brief, desk: Desk, signal: AbortSignal, meter: Meter) => Promise<Output>;
  /** Hold one part against its goal and what it was made from. */
  check: (brief: Brief, output: Output, signal: AbortSignal, meter: Meter) => Promise<Verdict>;
  /** Put the parts together. `known` lists what the checker never got fixed. */
  merge: (job: Job, parts: Parts, how: Model & { known: string[]; note?: string }, draft: Desk["draft"], signal: AbortSignal, meter: Meter) => Promise<Final>;
  /** Hold the result against the parts, with fresh eyes. */
  checkFinal: (job: Job, parts: Parts, final: Final, how: Model & { known: string[] }, signal: AbortSignal, meter: Meter) => Promise<Verdict>;
  /** Work out what a message in the middle of a job means. */
  hear: (text: string, job: Job, outputs: Record<string, Output>, how: Model & { started: boolean }, signal: AbortSignal, meter: Meter) => Promise<Heard>;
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
const SWAP = /(?:change|swap|replace|đổi|thay|sửa)\s+["“]?(.+?)["”]?\s+(?:to|with|into|for|thành|bằng|sang)\s+["“]?(.+?)["”]?[.!]?$/i;

const TWEAK = /^(?:đổi|thay|sửa|tăng|giảm|thêm|bớt|bỏ|cho thêm|còn|chỉ|doi|sua|tang|giam|them|bot|change|swap|replace|add|remove|raise|lower|only|instead|make (?:it|the|this|that|them))(?![\p{L}])/iu;

/** The few changes the script knows how to make. */
function edit(output: Output, note: string): Output | null {
  const color = COLORS.find(([words]) => words.test(note))?.[1];
  if (color && output.type === "poster") return { ...output, background: color };
  if (color && output.type === "page") return { ...output, color };
  if (/\b(short|shorter|cut)\b|ngắn/i.test(note) && output.type === "text") return { ...output, body: output.body.split(/\n\n/)[0] };
  const swap = SWAP.exec(note);
  if (!swap) return null;
  const from = swap[1].trim().toLowerCase();
  let hit = false;
  const walk = (value: unknown): unknown => {
    if (typeof value === "string") {
      const at = value.toLowerCase().indexOf(from);
      if (at < 0) return value;
      hit = true;
      return value.slice(0, at) + swap[2].trim() + value.slice(at + from.length);
    }
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === "type" || key === "picture" ? item : walk(item)]));
    return value;
  };
  const next = walk(output) as Output;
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
      const job = named(await scriptedJob(ask, lang, samples()));
      // Fetching the examples takes a moment, and another job may have come in since.
      if (signal.aborted) return job;
      final = job.final;
      worked = !samples().some((sample) => sample.ask.toLowerCase() === ask.toLowerCase());
      scripts.clear();
      for (const task of job.tasks) scripts.set(task.id, task);
      meter("0", guess({ tier, maker }, ask, job.tasks.map(({ who, title, goal, file, needs, brief }) => ({ who, title, goal, file, needs, brief })), 1500));
      return job;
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
    async hear(text, job, outputs, { tier, maker }, _signal, meter) {
      meter("0", guess({ tier, maker }, { ask: job.ask, text, outputs, parts: job.tasks.map(({ title, file }) => ({ title, file })) }, { kind: "change", note: text }));
      const kind = kindOfAsk(text);
      // “Add a barbecue to the party” names a kind of job without being one.
      const other = samples().some((sample) => sample.ask.toLowerCase() === text.toLowerCase()) || (kind !== null && !TWEAK.test(text.trim()));
      const next = worked && !other && job.tasks.every((task) => scripts.has(task.id)) ? revise(job.ask, text) : null;
      if (next) return { kind: "split", ask: next, say: WORDS[job.lang].anew(next) };
      // Work is only dropped for what is clearly another job. Anything else is a wish.
      const wish: Heard = { kind: "answer", text: WORDS[job.lang].cannot, keep: text };
      const wants = /\b(make|change|swap|replace|turn|use|shorter|cut|colou?r)\b|đổi|thay|sửa|ngắn|màu/i.test(text);
      if (!wants) return other ? { kind: "job" } : wish;
      const swap = SWAP.exec(text)?.[1].toLowerCase();
      const of = (task: Task) => outputs[task.id] ?? script(job, task).output;
      const able = job.tasks.filter((task) => edit(of(task), text));
      const called = mentioned(text).map(({ id }) => id);
      const meant = job.tasks.filter((task) => called.includes(task.who) || text.includes(task.file) || KINDS[task.type].test(text));
      const task = meant.find((item) => able.includes(item)) ?? (meant.length && !swap ? undefined : able[0]);
      if (!task && !swap && !called.length && other) return { kind: "job" };
      if (task) return { kind: "change", task: task.id, note: text };
      return wish;
    },
  };
}
