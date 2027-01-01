import type { Agent, Ask, AskAnswer, ChangedFile, ErrorCode, Event, Job, Merge, Note, Plan, Project, Review, Run, Spend, Step } from "./wire.ts";
import { errorOf, type DevError, type Link } from "./client.ts";

export type RunLog = Run & { agent: string | null; at: number; text: string };
export type Asked = Ask & { agent: string | null; at: number; answer: AskAnswer | null };
export type Trouble = { agent: string | null; at: number; code: ErrorCode; message: string; retryIn: number | null };
/** One line of the log. The words are made by whoever shows it. */
export type LogLine = { seq: number; at: number; agent: string | null; body: Event["body"] };

/** Everything known about one job. */
export type Book = {
  job: Job;
  plan: Plan | null;
  agents: Agent[];
  steps: Record<string, Step[]>;
  runs: RunLog[];
  files: Record<string, { version: number; files: ChangedFile[] }>;
  asks: Asked[];
  reviews: (Review & { at: number })[];
  merges: Merge[];
  notes: Note[];
  checkpoints: { n: number; title: string; agent: string | null; at: number }[];
  /** Pages that an agent looked at. The pictures are asked for when somebody wants to see them. */
  shots: { n: number; title: string; page: string; troubles: number; agent: string | null; at: number }[];
  /** The last thing that went wrong, until something goes right again for the same agent. */
  troubles: Trouble[];
  summary: { version: number; text: string } | null;
  log: LogLine[];
};

export type DevState = {
  /** Which start of the server this is about. */
  run: string | null;
  last: number;
  projects: Project[];
  /** Newest last. */
  jobs: Book[];
};

export const NOTHING: DevState = { run: null, last: 0, projects: [], jobs: [] };
/** What one run may print before the start of it is let go. */
const PRINTED = 12_000_000;
/** Cut now and then in one go, not a little for every line. */
const cut = (text: string) => (text.length > PRINTED ? text.slice(text.indexOf("\n", text.length - PRINTED * 0.75) + 1) : text);

/** Puts `item` in the place of the one that is the same thing, or at the end. */
function put<T>(list: T[], item: T, same: (one: T) => boolean): T[] {
  const at = list.findIndex(same);
  return at < 0 ? [...list, item] : list.map((one, n) => (n === at ? item : one));
}
const openBook = (job: Job): Book => ({ job, plan: null, agents: [], steps: {}, runs: [], files: {}, asks: [], reviews: [], merges: [], notes: [], checkpoints: [], shots: [], troubles: [], summary: null, log: [] });

/** The state after one more event. Nothing else ever changes it, so the same events always give the same state. */
export function fold(state: DevState, event: Event): DevState {
  const { body, agent, at } = event;
  if (body.kind === "hello") return { ...state, run: body.run };
  if (body.kind === "gap") return { ...NOTHING, run: state.run };
  if (event.seq <= state.last) return state;
  const next = { ...state, last: event.seq };
  if (body.kind === "project") return { ...next, projects: put(state.projects, body.project, ({ id }) => id === body.project.id) };
  if (body.kind === "job" && !state.jobs.some(({ job }) => job.id === body.job.id)) return { ...next, jobs: [...state.jobs, { ...openBook(body.job), log: [{ seq: event.seq, at, agent, body }] }] };
  if (!event.job) return next;
  return { ...next, jobs: state.jobs.map((book) => (book.job.id === event.job ? page(book, event) : book)) };
}

function page(book: Book, { seq, body, agent, at }: Event): Book {
  // What a command prints goes to its run, and a running step is only news once.
  const next = body.kind === "output" ? book : { ...book, log: [...book.log, { seq, at, agent, body }] };
  switch (body.kind) {
    case "job": return { ...next, job: body.job };
    case "plan": return { ...next, plan: body.plan };
    case "agent": return { ...next, agents: put(book.agents, body.agent, ({ id }) => id === body.agent.id), troubles: ["working", "done"].includes(body.agent.state) ? book.troubles.filter((one) => one.agent !== agent) : book.troubles };
    case "step": { const who = agent ?? ""; return { ...next, steps: { ...book.steps, [who]: put(book.steps[who] ?? [], body.step, ({ n }) => n === body.step.n) } }; }
    case "run": { const known = book.runs.find(({ id }) => id === body.run.id); return { ...next, runs: put(book.runs, { ...body.run, agent, at: known?.at ?? at, text: known?.text ?? "" }, ({ id }) => id === body.run.id) }; }
    case "output": return { ...next, runs: book.runs.map((run) => (run.id === body.run ? { ...run, text: cut(run.text + body.text) } : run)) };
    case "files": return { ...next, files: { ...book.files, [agent ?? ""]: { version: body.version, files: body.files } } };
    case "ask": return { ...next, asks: put(book.asks, { ...body.ask, agent, at, answer: null }, ({ id }) => id === body.ask.id) };
    case "answered": return { ...next, asks: book.asks.map((ask) => (ask.id === body.ask ? { ...ask, answer: body.answer } : ask)) };
    case "review": return { ...next, reviews: put(book.reviews, { ...body.review, at }, ({ part, round }) => part === body.review.part && round === body.review.round) };
    case "merge": return { ...next, merges: put(book.merges, body.merge, ({ part }) => part === body.merge.part) };
    case "note": return { ...next, notes: put(book.notes, body.note, ({ id }) => id === body.note.id) };
    case "checkpoint": return { ...next, checkpoints: put(book.checkpoints, { n: body.n, title: body.title, agent, at }, ({ n }) => n === body.n) };
    case "shot": return { ...next, shots: put(book.shots, { n: body.n, title: body.title, page: body.page, troubles: body.troubles, agent, at }, ({ n }) => n === body.n) };
    case "trouble": return { ...next, troubles: put(book.troubles, { agent, at, code: body.code, message: body.message, retryIn: body.retryIn }, (one) => one.agent === agent) };
    case "summary": return { ...next, summary: { version: body.version, text: body.text } };
    default: return next;
  }
}

/** `on`: events come in. `off`: it tries again at `again`. `no`: the server does not want us, and trying again does not help. */
export type LineState = { state: "wait" | "on" } | { state: "off"; again: number } | { state: "no"; error: DevError };
export type Shown = { data: DevState; line: LineState };

const PAUSES = [500, 1000, 2000, 4000, 8000, 15_000];
type Options = { pauses?: number[] };

/** Keeps the line of events open and the state up to date. Made for `useSyncExternalStore`. */
export class DevStore {
  link: Link;
  private shown: Shown = { data: NOTHING, line: { state: "wait" } };
  private listeners = new Set<() => void>();
  private ears = new Set<(event: Event) => void>();
  private pauses: number[];
  private stop: AbortController | null = null;
  private wake: (() => void) | null = null;
  private told = false;

  constructor(link: Link, { pauses = PAUSES }: Options = {}) { this.link = link; this.pauses = pauses; }

  get = () => this.shown;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  /** Hears every event as it comes, for what is not kept in the state, such as files that changed on disk. */
  hear(ear: (event: Event) => void) { this.ears.add(ear); return () => { this.ears.delete(ear); }; }

  private show(next: Partial<Shown>) {
    this.shown = { ...this.shown, ...next };
    if (this.told) return;
    // Many events come in one piece, and the page needs to hear of them only once.
    this.told = true;
    setTimeout(() => { this.told = false; for (const listener of [...this.listeners]) listener(); }, 0);
  }

  private take(event: Event) {
    const { data } = this.shown;
    const { body } = event;
    // Another start of the server, or one that forgot: what is here is about something that is gone.
    if (body.kind === "hello" && data.run !== null && (body.run !== data.run || body.latest < data.last)) {
      const behind = data.last > 0;
      this.show({ data: { ...NOTHING, run: body.run }, line: { state: "on" } });
      this.lost(event);
      return behind;
    }
    this.show({ data: fold(data, event), line: { state: "on" } });
    if (body.kind === "gap") this.lost(event);
    else for (const ear of [...this.ears]) ear(event);
    return false;
  }

  /** Whatever was read from disk may be old now. */
  private lost({ at }: Event) {
    for (const ear of [...this.ears]) ear({ seq: 0, at, job: null, agent: null, body: { kind: "disk", project: "", paths: [], all: true } });
  }

  /** Starts listening. It keeps going until `close`. */
  open() {
    if (this.stop) return;
    const stop = new AbortController();
    this.stop = stop;
    void this.keep(stop.signal);
  }

  private async keep(signal: AbortSignal) {
    let failed = 0;
    while (!signal.aborted) {
      const round = new AbortController();
      const end = () => round.abort();
      signal.addEventListener("abort", end);
      let fresh = false;
      try {
        await this.link.events(this.shown.data.last, (event) => {
          if (round.signal.aborted) return;
          failed = 0;
          // The rest of this line follows on what is gone, so ask again from the start.
          if (this.take(event)) { fresh = true; round.abort(); }
        }, round.signal);
      } catch (error) {
        const problem = errorOf(error);
        if (!signal.aborted && ["noToken", "badToken", "foreignHost", "foreignOrigin"].includes(problem.code)) { this.stop = null; this.show({ line: { state: "no", error: problem } }); return; }
      } finally { signal.removeEventListener("abort", end); }
      if (signal.aborted) return;
      if (fresh) continue;
      const pause = this.pauses[Math.min(failed++, this.pauses.length - 1)];
      this.show({ line: { state: "off", again: Date.now() + pause } });
      await new Promise<void>((go) => { const timer = setTimeout(go, pause); this.wake = () => { clearTimeout(timer); go(); }; });
      this.wake = null;
    }
  }

  /** Tries again now instead of later. */
  retry() { this.wake?.(); }

  close() { this.stop?.abort(); this.stop = null; this.wake?.(); }
}

/** What a job cost so far. The agents say it sooner than the job does. */
export function spentOn({ job, agents }: Book): Spend {
  const all = agents.reduce((sum, { spend }) => ({ input: sum.input + spend.input, cached: sum.cached + spend.cached, output: sum.output + spend.output, usd: sum.usd === null || spend.usd === null ? null : sum.usd + spend.usd }), { input: 0, cached: 0, output: 0, usd: 0 } as Spend);
  return all.input + all.output > job.spend.input + job.spend.output ? all : job.spend;
}

/** How much waits for the person. */
export const waitsFor = (book: Book | null) => (!book || isOver(book) ? 0 : openAsks(book).length + (["approval", "ready"].includes(book.job.state) ? 1 : 0));

/** Who can be waited for: the questions nobody answered yet. */
export const openAsks = (book: Book) => (["ready", "accepted", "stopped", "failed"].includes(book.job.state) ? [] : book.asks.filter(({ answer, agent }) => answer === null && book.agents.find(({ id }) => id === agent)?.state !== "stopped"));
export const isOver = ({ job }: Book) => ["accepted", "stopped", "failed"].includes(job.state);
