import { COFFEE, DOOR, MEETING, line, open, route, seat, type Spot } from "../scene/world";
import { MAKERS, makerName, STAFF, above, cheaper, mentioned, named, person, recall, rename, type Maker, type Model, type Role, type Tier } from "./staff";
import { kindOf, type Final, type Job, type Lang, type Task } from "./jobs";
import type { Draft, Output } from "./outputs";
import { onCall, type Brief, type Crew, type Parts } from "./crew";
import { modelId, type Meter, type Spend, type Step } from "./cost";
import { Trouble } from "./trouble";
import type { Boss } from "../scene/night";
import { firstLook, loadLook, lookOf, type Look } from "../content/looks";
import { loadSpeech, speech, spoken } from "../content/speech";
import { later } from "../lib/later";
import type { Back } from "./library/ask";
import type { Kept } from "./kept";
import { intentOf, langOf, makerIn, renameOf, retries, skipsBoard, tierOf, type Words } from "../content/words";

/** main.tsx has fetched this one before anything is drawn. */
function opening(): Look {
  const { id, lang } = firstLook();
  const look = lookOf(id, lang) ?? lookOf("office", "en");
  if (!look) throw Error("The look has to be there before the page: loadLook(firstLook())");
  return named(look);
}

type Face = "up" | "down" | "left" | "right";
export type Actor = {
  id: Role; x: number; y: number; face: Face; step: number; hidden: boolean; paper: boolean;
  say: string; busy: string; done: number;
  /** Held up: by someone else's work, or by a mistake. Shown over their head. */
  mood: "" | "waiting" | "fixing"; waitsFor: string;
};
export type Bar = { who: Role; from: number; to: number | null; kind: "work" | "fix" | "check" | "plan" | "wait"; label: string };
export type Line = { id: number; kind: "run" | "pass" | "ok" | "bad" | "note"; who: Role; to?: Role; text: string };
export type Status = "todo" | "waiting" | "doing" | "checking" | "fixing" | "done";
/** The task board. `final` in `status` is the lead’s own part: putting it all together. */
export type Plan = { job: Job; status: Record<string, Status>; owner: Record<string, Role>; tier: Record<string, Tier>; maker: Record<string, Maker> };
export const FINAL = "final";
/** The talk between you and the lead. It outlives the job; a plan keeps the state it ended in. */
export type Message = { id: number; from: "you" | "lead"; text: string; plan?: Plan };
export type Phase = "idle" | "planning" | "asking" | "working" | "merging" | "done";
/** A piece of work that keeps failing, and waits while the others carry on. `next` is when it tries again by itself, in Date.now() time: 0 while it is trying, null when only you can help. */
export type Stuck = { id: number; who: Role; part: string | null; step: Step; reason: string; next: number | null };
export type View = { phase: Phase; plan: Plan | null; bars: Bar[]; time: number; lines: Line[]; chat: Message[]; away: Role[]; live: boolean; look: Look; striking: boolean; paused: boolean; models: Record<Role, Tier>; makers: Record<Role, Maker>;
  /** Makers there is a key for. The demo pretends to have them all. */
  ready: readonly Maker[];
  /** Every call to a model since the page opened, and the number of the job on the floor. */
  spends: Spend[]; job: number;
  stuck: Stuck[];
  /** What the lead wants to know before a job starts, or why it cannot be done here. */
  back: Back | null };
/** Is anyone stuck on this part, its maker or the checker? */
export const isStuck = (view: View, part: string) => view.stuck.some((item) => item.part === part);
/** One piece of paper on the table. */
export type Paper = { draft: Draft | null; output: Output | null; missed: string;
  /** You wrote on it. */
  mine?: boolean };

const SPEED = 4.2;
/** Why somebody gets a visit, and what the developer shouts on the way there. */
type Why = "fixing" | "waiting" | "busy";
const SHOUTS: Record<Why, string[]> = { fixing: ["Lại sai à?", "Ai duyệt cái này?"], waiting: ["Đứng đó làm gì?", "Rảnh thế à?"], busy: ["Nhanh lên!", "Xong chưa?", "9 giờ demo rồi!"] };
/** Where he hangs about in between. */
const BEAT: Spot[] = [{ x: 7, y: 6 }, { x: 11, y: 7 }, { x: 6, y: 4 }, { x: 11, y: 5 }];

/** The prepared answers. Only a job needs them, so they come after the page. */
export const PREPARED = later(async () => ({ ...(await import("./script")), ...(await import("./revise")), ...(await import("./library/ask")), ...(await import("./library/match")), samples: (await import("./samples")).SAMPLES }));

/** Moves the people about while a crew does the thinking. Every wait is in office time, so it can be sped up or thrown away. */
export class Director {
  constructor() {
    recall();
    const { look } = this.view;
    this.lang = look.lang;
    this.view = { ...this.view, chat: [{ id: -1, from: "lead", text: look.hello }] };
  }
  actors: Actor[] = STAFF.map(({ id }) => ({ id, x: seat(id).x, y: seat(id).y, face: "up", step: 0, hidden: false, paper: false, say: "", busy: "", done: 0, mood: "", waitsFor: "" }));
  /** Messages in flight, drawn across the floor. */
  links: { from: Role; to: Role; at: number }[] = [];
  /** Changes many times a second, so it is read by whoever shows it and not sent round as news. */
  papers: Record<string, Paper> = {};
  hired = new Set<Role>(STAFF.map(({ id }) => id));
  /** Show the board and wait for a yes before anyone starts. */
  askFirst = true;
  /** Nobody has touched the page: the demo says yes to itself after a while. */
  auto = false;
  rate = 1;
  still = false;
  now = 0;
  private sleep = (seconds: number) => new Promise<void>((go) => { this.waits.push({ at: this.now + seconds, go }); });
  private played: Crew | null = null;
  readonly script: Crew = onCall(false, async () => (this.played ??= (await PREPARED.load()).scriptCrew(this.sleep, () => this.now)));
  crew: Crew = this.script;
  view: View = { phase: "idle", plan: null, bars: [], time: 0, lines: [], away: [], live: false, look: opening(), striking: false, paused: false, spends: [], job: 0, stuck: [], back: null, ready: MAKERS, makers: Object.fromEntries(STAFF.map(({ id }) => [id, "claude"])) as Record<Role, Maker>, models: Object.fromEntries(STAFF.map(({ id, tier }) => [id, tier])) as Record<Role, Tier>, chat: [] };
  onView: (view: View) => void = () => {};
  private count = 0;
  private begun = 0;
  private lang: Lang = "en";
  private waits: { at: number; go: () => void }[] = [];
  private movers = new Map<Actor, { path: Spot[]; go: () => void }>();
  private answer: (() => void) | null = null;
  private calls = new AbortController();
  /** Real seconds before the same maker is asked again, one for each extra try. */
  patience = [2, 6];
  /** Real seconds between tries once nobody could do it. After the last one it waits for you. */
  later = [30, 60, 120, 300, 600, 900];
  /** Makers that are out, and until when, so nobody else wastes a call on them. */
  private down = new Map<Maker, number>();
  /** How to get everything that is stuck going again. */
  private wakes = new Map<number, () => void>();
  /** What the lead has already said about who steps in. */
  private told = new Set<string>();
  /** What you asked to change, by task: still to do, and everything so far. */
  private notes: Record<string, string[]> = {};
  private wishes: Record<string, string[]> = {};
  private redoing = new Set<string>();
  /** Counts your changes, so the result is put together again when one comes in late. */
  private edits = 0;
  private finishing = false;
  /** Parts that never got past the checker. */
  private known: Record<string, string> = {};
  /** Models you picked for a person. The lead’s own choice comes second. */
  private picked: Partial<Record<Role, Tier>> = {};
  private chosen: Partial<Record<Role, Maker>> = {};
  private connected: readonly Maker[] = [];
  /** A plan you made yourself, which the lead takes as it is. */
  private given: Job | null = null;
  /** The job you already said yes to, before it got here. */
  private agreed: Job | null = null;
  /** A job from before the page closed, until it is on the floor again. */
  private kept: Kept | null = null;
  /** What the lead is splitting right now. */
  private wanted = "";
  /** A request the lead has a question about. */
  private open: string | null = null;
  private desks = new Map<Role, Promise<void>>();

  actor = (id: Role) => this.actors.find((item) => item.id === id)!;
  private tell(change: Partial<View> = {}) {
    this.view = { ...this.view, ...change, time: this.clock };
    this.onView(this.view);
  }
  private print(kind: Line["kind"], who: Role, text: string, to?: Role) {
    if (to) this.links = [...this.links.filter((link) => this.now - link.at < 2), { from: who, to, at: this.now }];
    this.tell({ lines: [...this.view.lines.slice(-200), { id: this.count++, kind, who, to, text }] });
  }
  private say(from: Message["from"], text: string, plan?: Plan) {
    this.tell({ chat: [...this.view.chat.slice(-60), { id: this.count++, from, text, plan }] });
  }
  private get words(): Words { return named({ ...speech(this.lang).words, ...(this.lang === "vi" ? this.look.words : {}) }); }
  get look() { return this.view.look; }
  /** Office seconds since the job came in. */
  get clock() { return this.now - this.begun; }

  /** Holds everybody where they are, so there is time to read. Real answers still come in and wait. */
  pause(on: boolean) { this.tell({ paused: on }); }

  tick(delta: number) {
    if (this.view.paused) return;
    if (this.look.id === "night") this.walkBoss(Math.min(0.1, delta));
    const dt = Math.min(0.1, delta) * this.rate;
    this.now += dt;
    for (const [actor, move] of [...this.movers]) {
      let left = this.still ? 1e6 : SPEED * dt;
      while (left > 0 && move.path.length) {
        const to = move.path[0];
        const [dx, dy] = [to.x - actor.x, to.y - actor.y];
        const far = Math.hypot(dx, dy);
        if (far > 0.01) actor.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
        if (far <= left) { actor.x = to.x; actor.y = to.y; left -= far; move.path.shift(); if (!move.path.length && to.face) actor.face = to.face; }
        else { actor.x += (dx / far) * left; actor.y += (dy / far) * left; left = 0; }
      }
      actor.step += dt * 7;
      if (!move.path.length) { actor.step = 0; this.movers.delete(actor); move.go(); }
    }
    const due = this.waits.filter((wait) => wait.at <= this.now);
    if (due.length) { this.waits = this.waits.filter((wait) => wait.at > this.now); due.forEach((wait) => wait.go()); }
  }

  /** Drops whatever was going on. Old promises are never answered, so old plans just stop. */
  private clear() {
    this.calls.abort();
    this.calls = new AbortController();
    this.wakes.clear();
    this.told.clear();
    this.view = { ...this.view, stuck: [], back: null };
    this.waits = [];
    this.movers.clear();
    this.answer = null;
    this.notes = {};
    this.wishes = {};
    this.redoing.clear();
    this.edits = 0;
    this.finishing = false;
    this.known = {};
    this.open = null;
    this.queue = Promise.resolve();
    this.waiting = 0;
    this.cracks = 0;
    this.spent = false;
    this.lastHit = {};
    this.bossSays = "";
    this.aim = null;
    this.bossPath = [];
    if (this.view.striking) { this.rate = 1; this.pushes = 0; this.view = { ...this.view, striking: false }; }
    if (this.view.paused) this.view = { ...this.view, paused: false };
    this.desks.clear();
    this.links = [];
    for (const actor of this.actors) Object.assign(actor, { say: "", busy: "", done: 0, paper: false, step: 0, mood: "", waitsFor: "" });
  }
  /** Puts one question to the crew on somebody’s bill. What was used stays on it, also when the job is dropped. */
  private bill(who: Role, step: Step, part: string | null): Meter {
    const ticket = this.count++;
    const { live: real } = this.crew;
    const { job } = this.view;
    return (call, uses) => {
      const id = `${ticket}-${call}`;
      const { spends } = this.view;
      const spend: Spend = { id, job, who, step, part, real, uses };
      this.tell({ spends: spends.some((item) => item.id === id) ? spends.map((item) => (item.id === id ? spend : item)) : [...spends, spend] });
    };
  }
  /** Waits for the crew, unless the job was dropped in the meantime. */
  private once<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const { signal } = this.calls;
    return new Promise((done, fail) => { work(signal).then((value) => { if (!signal.aborted) done(value); }, (error) => { if (!signal.aborted) fail(error); }); });
  }
  /** Real time, unlike `sleep`: a maker does not recover faster because the office does. */
  private rest = (seconds: number, signal = this.calls.signal) => new Promise<void>((go) => {
    const timer = setTimeout(go, seconds * 1000);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  });
  /**
   * Gets one answer, whatever it takes: the same maker again, then another one that is connected, then waiting until something changes.
   * Only this piece of work waits. Every try gets a line of its own on the bill, because every try may cost money.
   */
  private async from<T>(who: Role, step: Step, part: string | null, wanted: () => Model, work: (signal: AbortSignal, meter: Meter, model: Model) => Promise<T>): Promise<T> {
    const go = (model: Model) => this.once((signal) => work(signal, this.bill(who, step, part), model));
    if (!this.crew.live) return go(wanted());
    const id = this.count++;
    const actor = this.actor(who);
    const usual = actor.busy;
    // While you talk to the lead, she may be busy with something else.
    const show = (text: string) => { if (step !== "talk") actor.busy = text; };
    let held = false;
    for (let times = 0; ; times++) {
      const { maker: first, tier } = wanted();
      const all = [first, ...this.connected.filter((maker) => maker !== first)].filter((maker, _, list) => this.connected.includes(maker) || list.length === 1);
      const up = all.filter((maker) => (this.down.get(maker) ?? 0) < Date.now());
      let last = new Trouble("?");
      for (const maker of held ? all : up.length ? up : all.slice(0, 1)) {
        if (maker !== first && !held) this.stepsIn(who, step, part, first, maker);
        for (let n = 0; ; n++) {
          show(usual);
          try {
            const value = await go({ maker, tier });
            this.down.delete(maker);
            this.wakes.delete(id);
            if (held) {
              if (maker !== first) this.stepsIn(who, step, part, first, maker);
              this.tell({ stuck: this.view.stuck.filter((item) => item.id !== id) });
              this.print("note", who, this.words.resumed);
            }
            return value;
          } catch (error) {
            last = error instanceof Trouble ? error : new Trouble(error instanceof Error ? error.message : String(error), { all: true });
          }
          const { again, wait = 0 } = last.hint;
          const pause = this.patience[n];
          // Nobody sits through a long wait when somebody else can do it.
          if (!again || held || pause === undefined || wait > 20) break;
          this.print("note", who, this.words.again(last.message));
          show(this.words.trying);
          await this.rest(Math.max(pause, wait));
        }
        if (last.hint.all) break;
        if (last.hint.down) this.down.set(maker, Date.now() + (last.hint.again ? Math.max(120, last.hint.wait ?? 0) : 600) * 1000);
      }
      const { again, all: ours, wait = 0 } = last.hint;
      // Nothing is lost yet when the split fails, and a remark can be made again.
      if ((step === "plan" && ours && !again) || step === "talk") throw last;
      const next = again && times < this.later.length ? Math.max(this.later[times], wait) : null;
      show(this.words.waiting);
      // Nobody took over after all.
      if (!held) this.give(step, part, first);
      if (await this.hold({ id, who, part, step, reason: last.message, next: next === null ? null : Date.now() + next * 1000 }, held)) times = -1;
      held = true;
    }
  }
  /** Waits for the clock, or for you. True when it was you. */
  private hold(stuck: Stuck, known: boolean): Promise<boolean> {
    const { signal } = this.calls;
    const others = this.view.stuck.filter(({ id }) => id !== stuck.id);
    if (!known) {
      this.print("note", stuck.who, `${this.words.waiting}: ${stuck.reason}`);
      // One fault often stops several people at once. The lead tells you once.
      if (!others.some(({ reason }) => reason === stuck.reason)) this.say("lead", this.words.held(this.name(stuck.who), stuck.reason, stuck.next !== null));
    }
    this.tell({ stuck: [...others, stuck].sort((a, b) => a.id - b.id) });
    return new Promise((go) => {
      const wake = (you: boolean) => {
        if (signal.aborted || !this.wakes.delete(stuck.id)) return;
        this.tell({ stuck: this.view.stuck.map((item) => (item.id === stuck.id ? { ...item, next: 0 } : item)) });
        go(you);
      };
      this.wakes.set(stuck.id, () => wake(true));
      if (stuck.next !== null) void this.rest((stuck.next - Date.now()) / 1000, signal).then(() => wake(false));
    });
  }
  /** Somebody else’s model takes over. For a part that stays so, and the board shows it. */
  private stepsIn(who: Role, step: Step, part: string | null, from: Maker, to: Maker) {
    this.give(step, part, to);
    const words = this.words.stepsIn(makerName(from, this.lang), makerName(to, this.lang));
    this.print("note", who, words);
    if (step === "talk" || this.told.has(`${from} ${to}`)) return;
    this.told.add(`${from} ${to}`);
    this.say("lead", words);
  }
  private give(step: Step, part: string | null, maker: Maker) {
    const { plan } = this.view;
    if (plan && part && (step === "make" || step === "fix") && plan.maker[part] !== maker) this.board({ ...plan, maker: { ...plan.maker, [part]: maker } });
  }
  /** Try everything that is stuck again, now. */
  retry() {
    this.down.clear();
    for (const wake of [...this.wakes.values()]) wake();
  }
  /** Is this part waiting for a model? Then it can still be given another one. */
  held = (part: string) => this.view.stuck.some((item) => item.part === part && (item.step === "make" || item.step === "fix"));
  private fail(error: unknown) {
    const { plan } = this.view;
    this.clear();
    this.goBack();
    this.tell({ phase: "idle", bars: this.view.bars.map((bar) => (bar.to === null ? { ...bar, to: this.clock } : bar)) });
    for (const id of Object.keys(plan?.status ?? {})) if (plan!.status[id] !== "done") this.mark(id, "todo");
    this.say("lead", this.words.failed(error instanceof Error ? error.message : String(error)));
  }

  private walk = (actor: Actor, to: Spot) => new Promise<void>((go) => { this.movers.set(actor, { path: route(actor, to), go }); });
  private async speak(actor: Actor, text: string, seconds = 1.8) {
    actor.say = text;
    await this.sleep(seconds);
    if (actor.say === text) actor.say = "";
  }
  private team = () => this.actors.filter((actor) => this.hired.has(actor.id));
  private goBack() {
    for (const actor of this.actors) { actor.hidden = !this.hired.has(actor.id); if (!actor.hidden) void this.walk(actor, seat(actor.id)); }
  }
  private mark(id: string, status: Status) {
    const old = this.view.plan!;
    this.board({ ...old, status: { ...old.status, [id]: status } });
  }
  /** The chat shows the same board, so both change together. */
  private board(plan: Plan) {
    const old = this.view.plan;
    this.tell({ plan, chat: this.view.chat.map((item) => (item.plan === old ? { ...item, plan } : item)) });
  }
  private log(who: Role, kind: Bar["kind"], label: string) {
    const bar: Bar = { who, kind, label, from: this.clock, to: null };
    this.tell({ bars: [...this.view.bars, bar] });
    return () => { bar.to = this.clock; this.tell({ bars: [...this.view.bars] }); };
  }
  /** Someone sits down and works until the crew has an answer. */
  private async busy<T>(actor: Actor, kind: Bar["kind"], label: string, text: string, work: (progress: (done: number) => void) => Promise<T>): Promise<T> {
    const end = this.log(actor.id, kind, label);
    const begin = this.now;
    let told = false;
    let over = false;
    actor.busy = text;
    actor.done = 0;
    // Nobody knows how long a real answer takes: the bar slows down and never quite fills.
    const creep = async () => { while (!over && !told) { actor.done = 1 - Math.exp((begin - this.now) / 9); await this.sleep(0.1); } };
    void creep();
    try {
      return await work((done) => { told = true; actor.done = done; });
    } finally {
      over = true;
      Object.assign(actor, { busy: "", done: 0 });
      end();
    }
  }
  /** One thing at a time at each desk. */
  private async sit(id: Role) {
    const before = this.desks.get(id);
    let free = () => {};
    this.desks.set(id, new Promise((go) => { free = go; }));
    await before;
    return free;
  }
  private make(actor: Actor, task: Task, kind: "work" | "fix", change?: { note: string }) {
    const { job } = this.view.plan!;
    const paper = this.papers[task.id];
    const model = (): Model => ({ tier: this.view.plan!.tier[task.id], maker: this.view.plan!.maker[task.id] });
    const brief: Brief = { job, task, inputs: this.inputs(task), wishes: this.wishes[task.id] ?? [], ...model(), previous: change && paper.output ? paper.output : undefined, note: change?.note };
    return this.busy(actor, kind, change ? `Changing: ${task.title}` : task.title, change ? this.look.said.changing : task.doing, (progress) =>
      this.from(actor.id, kind === "fix" ? "fix" : "make", task.id, model, (signal, meter, now) => {
        // Half a paper from a try that broke off is no use to anyone.
        paper.draft = null;
        return this.crew.make({ ...brief, ...now }, { progress, step: (command) => { if (!signal.aborted) this.print("run", actor.id, command); }, draft: (draft) => { if (!signal.aborted) paper.draft = draft; } }, signal, meter);
      }),
    ).then((output) => { paper.output = output; paper.draft = null; });
  }
  private modelOf = (id: string) => { const { tier, maker } = this.view.plan!; return modelId({ tier: tier[id], maker: maker[id] }); };
  private inputs = (task: Task) => task.needs.flatMap((id) => { const { output } = this.papers[id]; return output ? [{ file: this.task(id).file, output }] : []; });
  private task = (id: string) => this.view.plan!.job.tasks.find((task) => task.id === id)!;
  private owner = (task: Task): Role => this.view.plan!.owner[task.id];
  /** Null when it is the lead, who says “I”. */
  private name = (id: Role) => (id === "lead" ? null : person(id).name);

  /** Drops the job and sends everyone back to their desk. */
  private stop() {
    this.clear();
    this.goBack();
    this.papers = {};
    this.tell({ phase: "idle", plan: null, bars: [], lines: [] });
  }

  /** Staff changes take effect at once, and the job starts over with whoever is in. */
  setHired(id: Role, on: boolean) {
    const { plan, phase } = this.view;
    // A job that is still being split is a job too.
    const ask = plan?.job.ask ?? (phase === "planning" ? this.wanted : undefined);
    const kept = this.unfinished() ?? this.kept;
    if (on) this.hired.add(id); else this.hired.delete(id);
    this.tell({ away: STAFF.filter((item) => !this.hired.has(item.id)).map((item) => item.id) });
    this.say("lead", on ? this.words.comes(person(id).name, !!ask) : this.words.goes(person(id).name, !!ask));
    if (!ask) return this.stop();
    void this.run(ask, true, kept?.job ?? this.given);
    // What is done stays done; the new split of the rest is for you to look at.
    if (kept) this.kept = { ...kept, asked: true };
  }

  /** Another name for someone, everywhere at once. False when it is taken. */
  rename(id: Role, name: string) {
    const done = rename(id, name);
    if (done) this.tell({ look: named(lookOf(this.look.id, this.look.lang) ?? this.look) });
    return done;
  }

  /** The look that was asked for last, in case another one is still on its way. */
  private turning: Pick<Look, "id" | "lang"> | null = null;
  /** At once when it is there, otherwise as soon as it has been fetched. */
  setLook(next: Pick<Look, "id" | "lang">): void | Promise<void> {
    this.turning = null;
    if (next.id === this.look.id && next.lang === this.look.lang) return;
    const look = lookOf(next.id, next.lang);
    if (!look) {
      this.turning = next;
      return loadLook(next).then(() => { if (this.turning === next) return this.setLook(next); }, () => {});
    }
    this.stop();
    this.lang = look.lang;
    this.tell({ look: named(look), chat: [{ id: this.count++, from: "lead", text: look.hello }] });
  }
  sound = true;
  private grumbled = 0;
  private pushes = 0;
  /** Where the whip last went, in real milliseconds. */
  crack: { to: Role | null; at: number } = { to: null, at: -1e4 };
  /** It helps twice. Push on and they all stop, and only a treat gets them going again. */
  hurry(chosen?: Role) {
    if (this.view.striking) return;
    const { grumbles, patience, id } = this.look;
    if (id === "night") {
      // He finds his own victims; a click only sends him to somebody first.
      if (chosen) { this.aim = null; this.bossPath = []; this.chase(chosen); }
      return;
    }
    this.rate = Math.min(3, 1 + ++this.pushes);
    if (this.pushes >= patience) return this.strike();
    const crowd = this.team().filter((actor) => actor.id !== "lead");
    const target = crowd.find((actor) => actor.busy) ?? crowd[this.pushes % crowd.length] ?? this.actor("lead");
    void this.speak(target, grumbles[this.grumbled++ % grumbles.length], 2.4 * this.rate);
  }
  private strike() {
    this.rate = 0;
    for (const actor of this.team()) actor.say = actor.id === "lead" ? this.look.strike[0] : this.look.strike[1];
    this.tell({ striking: true });
    this.say("lead", this.words.strike);
  }

  /** The developer with the whip. Runs on real time, whatever the office clock does. */
  boss: Boss = { x: 7, y: 6, face: "right", step: 0 };
  private bossPath: Spot[] = [];
  bossSays = "";
  private aim: { id: Role; why: Why } | null = null;
  private stroll = 0;
  /** Cracks in this job, when each of them last had one, and whether the tokens have run out once. */
  private cracks = 0;
  private lastHit: Partial<Record<Role, number>> = {};
  private spent = false;
  private bossTimer = 0;
  private shout(text: string, seconds: number) { this.bossSays = text; this.bossTimer = seconds; }

  private why(actor: Actor): Why { return actor.mood === "fixing" ? "fixing" : actor.mood === "waiting" ? "waiting" : "busy"; }
  /** Mistakes first, then whoever stands about, then whoever has been left alone the longest. */
  private pick(): Role | null {
    const now = performance.now();
    const order: Why[] = ["fixing", "waiting", "busy"];
    const [first] = this.team()
      .filter((actor) => actor.id !== "lead" && (actor.mood || actor.busy) && now - (this.lastHit[actor.id] ?? -1e6) > 7000)
      .sort((a, b) => order.indexOf(this.why(a)) - order.indexOf(this.why(b)) || (this.lastHit[a.id] ?? 0) - (this.lastHit[b.id] ?? 0));
    return first?.id ?? null;
  }
  private chase(id: Role) {
    const target = this.actor(id);
    const why = this.why(target);
    this.aim = { id, why };
    const lines = SHOUTS[why];
    this.shout(lines[this.grumbled % lines.length], 1.6);
    // A free spot a little to the side, where the whip has room and nobody is in the way.
    const [x, y] = [Math.round(target.x), Math.round(target.y)];
    const spots = [2, -2, 3, -3].flatMap((dx) => [0, 1, -1, 2].map((dy) => ({ x: x + dx, y: y + dy }))).filter((spot) => open(spot.x, spot.y));
    const crowd = (spot: Spot) => this.actors.filter((actor) => !actor.hidden && Math.hypot(actor.x - spot.x, actor.y - spot.y) < 1.5).length;
    const cost = (spot: Spot) => crowd(spot) * 10 + Math.abs(spot.y - y) * 2 + Math.hypot(spot.x - this.boss.x, spot.y - this.boss.y) / 4;
    const [best] = spots.sort((a, b) => cost(a) - cost(b));
    this.bossPath = route(this.boss, best ?? { x, y });
  }
  private answerTo(actor: Actor, why: Why) {
    if (why === "waiting") return actor.waitsFor ? `Em chờ ${actor.waitsFor} mà!` : `Em chờ ${person("review").name} review!`;
    return why === "fixing" ? "Bạn hoàn toàn đúng!" : this.look.grumbles[this.grumbled % this.look.grumbles.length];
  }

  private walkBoss(dt: number) {
    const { boss } = this;
    if (this.bossTimer > 0 && (this.bossTimer -= dt) <= 0) this.bossSays = "";
    if (performance.now() - this.crack.at < (this.still ? 250 : 640)) return;
    if (this.bossPath.length) {
      let left = this.still ? 1e6 : (this.aim ? 8 : 1.4) * dt;
      while (left > 0 && this.bossPath.length) {
        const [to] = this.bossPath;
        const [dx, dy] = [to.x - boss.x, to.y - boss.y];
        const far = Math.hypot(dx, dy);
        if (far > 0.01) boss.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
        if (far <= left) { boss.x = to.x; boss.y = to.y; left -= far; this.bossPath.shift(); } else { boss.x += (dx / far) * left; boss.y += (dy / far) * left; left = 0; }
      }
      boss.step += dt * (this.aim ? 14 : 5);
      return;
    }
    boss.step = 0;
    this.stroll += dt;
    if (this.aim) {
      const { id, why } = this.aim;
      const target = this.actor(id);
      this.aim = null;
      this.stroll = 0;
      if (target.hidden) return;
      boss.face = target.x < boss.x ? "left" : "right";
      this.crack = { to: id, at: performance.now() };
      this.lastHit[id] = performance.now();
      this.cracks++;
      if (this.sound && navigator.userActivation?.hasBeenActive) void import("../scene/night").then(({ playCrack }) => playCrack(), () => {});
      if (this.view.striking) return;
      if (this.cracks >= this.look.patience && !this.spent && this.view.phase === "working") { this.spent = true; return this.strike(); }
      const line = this.answerTo(target, why);
      this.grumbled++;
      // Let the crack be seen before the bubble covers it.
      void this.sleep(0.65).then(() => this.speak(target, line, 1.8));
      return;
    }
    if (this.view.striking) {
      // Out of tokens. He looks at them, sighs and gets his card out.
      if (this.stroll > 1.2 && !this.bossSays) this.shout("Lại hết token...", 1.6);
      if (this.stroll > 3) { this.stroll = 0; this.shout("Quẹt thẻ, -$20", 2.2); this.treat(); }
      return;
    }
    if ((this.view.phase === "working" || this.view.phase === "merging") && this.stroll > 2.1) {
      const next = this.pick();
      if (next) return this.chase(next);
    }
    // Everyone is busy enough: wander about and look over shoulders.
    if (this.stroll > 2.2 && !this.still) { this.stroll = 0; this.bossPath = route(boss, BEAT[this.beat++ % BEAT.length]); }
  }
  private beat = 0;

  treat() {
    const { striking } = this.view;
    this.rate = 1;
    this.pushes = 0;
    this.tell({ striking: false });
    for (const actor of this.team()) { actor.say = ""; void this.speak(actor, actor.id === "review" ? this.look.thanks[0] : this.look.thanks[1], 1.8); }
    if (striking) this.say("lead", this.words.treated);
  }

  setCrew(crew: Crew) {
    this.stop();
    this.crew = crew;
    this.tell({ live: crew.live });
    this.settle();
  }
  /** Which makers there is a key for. Whoever worked with another one moves to the first that is. */
  connect(makers: readonly Maker[]) {
    this.connected = makers;
    this.settle();
    this.retry();
  }

  /** Yes to the board. */
  approve() {
    if (this.answer) this.answer();
    else this.say("lead", this.words.nothing);
  }

  /** Another model for one part, while it has not started. */
  setTier(id: string, tier: Tier, maker?: Maker) {
    const { plan } = this.view;
    if (plan) this.board({ ...plan, tier: { ...plan.tier, [id]: cheaper(tier, this.view.models.lead) }, maker: { ...plan.maker, [id]: maker ?? plan.maker[id] } });
    if (this.held(id)) this.retry();
  }
  /** Another model for a person, from now on. Nobody gets a bigger one than the lead, whoever makes it. */
  setModel(id: Role, tier: Tier | null, maker?: Maker) {
    if (tier) this.picked[id] = tier;
    if (maker) this.chosen[id] = maker;
    this.settle();
    this.retry();
  }
  /** Another maker for each of them. The sizes stay. */
  setMakers(makers: Record<Role, Maker>) {
    this.chosen = { ...makers };
    this.settle();
    this.retry();
  }
  model = (id: Role): Model => ({ tier: this.view.models[id], maker: this.view.makers[id] });
  /** Works out who has which model, and passes it on to the parts nobody has started. */
  private settle() {
    const lead = this.picked.lead ?? person("lead").tier;
    const ready = this.crew.live ? this.connected : MAKERS;
    const maker = (id: Role) => [this.chosen[id] ?? "claude"].find((it) => ready.includes(it)) ?? ready[0] ?? "claude";
    const old = this.view;
    this.tell({
      ready,
      models: Object.fromEntries(STAFF.map((item) => [item.id, cheaper(this.picked[item.id] ?? item.tier, lead)])) as Record<Role, Tier>,
      makers: Object.fromEntries(STAFF.map(({ id }) => [id, maker(id)])) as Record<Role, Maker>,
    });
    const { plan } = this.view;
    if (!plan) return;
    // What you picked on the board stays, unless the person it belongs to was given something else.
    const free = plan.job.tasks.filter(({ id }) => plan.status[id] === "todo" || plan.status[id] === "waiting" || this.held(id));
    this.board({
      ...plan,
      tier: { ...plan.tier, ...Object.fromEntries(free.filter(({ id }) => old.models[plan.owner[id]] !== this.view.models[plan.owner[id]] || old.models.lead !== this.view.models.lead).map((task) => [task.id, this.tierFor(task, plan.owner[task.id])])) },
      maker: { ...plan.maker, ...Object.fromEntries(free.filter(({ id }) => old.makers[plan.owner[id]] !== this.view.makers[plan.owner[id]] || !ready.includes(plan.maker[id])).map(({ id }) => [id, this.view.makers[plan.owner[id]]])) },
    });
  }
  private tierFor = (task: Task, owner: Role) => cheaper(this.picked[owner] ?? task.tier ?? this.view.models[owner], this.view.models.lead);

  /** Everything you type to the lead ends up here. */
  async listen(text: string) {
    this.lang = langOf(text) === "vi" || (this.lang === "vi" && !/[a-z]{3,} [a-z]{3,}/i.test(text)) ? "vi" : "en";
    if (!spoken(this.lang)) await loadSpeech(this.lang).catch(() => {});
    this.say("you", text);
    const { words } = this;
    const reply = (answer: string) => this.say("lead", answer);
    const { phase, plan } = this.view;
    const intent = intentOf(text);
    const other = renameOf(text);
    if (other) {
      const old = person(other.id).name;
      return reply(this.rename(other.id, other.name) ? words.renamed(old, person(other.id).name) : words.taken(other.name));
    }
    const [target] = mentioned(text);
    const maker = makerIn(text);
    if (maker && !this.view.ready.includes(maker)) return reply(words.noKey(makerName(maker, this.lang)));
    const tier = tierOf(text);
    if (tier || maker) {
      for (const { id } of STAFF) this.setModel(id, id === "lead" ? null : tier, maker ?? undefined);
      return reply(words.models([maker && makerName(maker, this.lang), tier].filter(Boolean).join(" ")));
    }
    const { stuck } = this.view;
    if (stuck.length && (intent === "yes" || retries(text))) { this.retry(); return reply(words.retrying); }
    // What is typed while a question is open answers it, unless it is another job altogether.
    const { back } = this.view;
    if (back?.kind === "vague" && !intent && !PREPARED.now?.kindOfAsk(text) && !PREPARED.now?.isWork(text)) return this.answerBack([text]);
    if (back?.kind === "vague" && intent === "yes") return this.answerBack();
    if (this.open && intent !== "stop") return this.run(`${this.open}\n${text}`, false, null, true);
    if (intent === "yes") return this.approve();
    if (intent === "no") return reply(phase === "asking" ? words.keep : words.fine);
    if (intent === "stop") { this.stop(); return reply(words.stopped); }
    if (intent === "hello") return reply(words.hello);
    if (target && (intent === "off" || intent === "back")) {
      const off = intent === "off";
      if (target.id === "lead") return reply(words.me);
      if (this.hired.has(target.id) !== off) return reply(words.already(target.name, off));
      return this.setHired(target.id, !off);
    }
    if (intent === "status" && plan && (phase === "working" || stuck.length)) {
      const waits = this.actors.filter((actor) => actor.waitsFor).map((actor): [string, string] => [person(actor.id).name, actor.waitsFor]);
      const done = Object.values(plan.status).filter((status) => status === "done").length;
      const busy = this.actors.filter((actor) => actor.busy && !stuck.some(({ who }) => who === actor.id)).map((actor) => person(actor.id).name);
      return reply([words.report(done, plan.job.tasks.length, busy, waits), ...stuck.map(({ who, reason, next }) => words.held(this.name(who), reason, next !== null))].join(" "));
    }
    if (phase === "planning" && (!stuck.length || intent === "status")) return reply(words.splitting);
    // Nothing is waited for once it is there, so a job starts the moment it is given.
    const prepared = this.crew.live ? null : PREPARED.now ?? await PREPARED.load().catch(() => null);
    const answer = prepared?.answerTo(text, this.lang);
    if (answer) return reply(answer);
    if (plan && phase !== "idle") {
      try {
        const outputs = Object.fromEntries(Object.entries(this.papers).flatMap(([id, { output }]) => (output ? [[id, output]] : [])));
        const heard = await this.from("lead", "talk", null, () => this.model("lead"), (signal, meter, model) => this.crew.hear(text, plan.job, outputs, { ...model, started: phase !== "asking", done: phase === "done" }, signal, meter));
        if (heard.kind === "answer") {
          const now = this.view.plan;
          if (heard.keep && now) this.board({ ...now, job: { ...now.job, ask: `${now.job.ask}\n${heard.keep}` } });
          return reply(heard.text);
        }
        if (heard.kind === "split") {
          await this.run(heard.ask ?? `${plan.job.ask}\n${text}`, false, heard.job ?? null, true, heard.say);
          return;
        }
        if (heard.kind === "change") return this.change(this.task(heard.task), heard.note);
      } catch (error) {
        return reply(words.failed(error instanceof Error ? error.message : String(error)));
      }
    }
    if (prepared && !prepared.samples.some((sample) => sample.ask.toLowerCase() === text.toLowerCase())) {
      const back = prepared.askBack(text, this.lang);
      if (back) { this.stop(); return this.tell({ back }); }
    }
    return this.run(text);
  }
  /** Starts the job the lead had a question about, with what you picked. Nothing picked is fine too: what is assumed gets written down. */
  async answerBack(answers: string[] = []) {
    const { back } = this.view;
    if (!back) return;
    const { withAnswers } = await PREPARED.load();
    const picked = answers.filter(Boolean);
    if (picked.length) this.say("you", picked.join(", "));
    return this.run(withAnswers(back.ask, picked));
  }

  /** Passes a wish on to one person. Everybody else keeps going. */
  private change(task: Task, note: string) {
    const owner = this.owner(task);
    this.say("lead", this.words.passed(this.name(owner), task.file));
    if (owner !== "lead") this.print("pass", "lead", `“${note}”`, owner);
    (this.wishes[task.id] ??= []).push(note);
    (this.notes[task.id] ??= []).push(note);
    this.edits++;
    // Unfinished work picks the note up by itself.
    if (this.view.plan!.status[task.id] === "done" && !this.redoing.has(task.id)) void this.redo(task).catch((error) => this.fail(error));
  }

  private async redo(task: Task) {
    const again = this.view.phase === "done";
    const actor = this.actor(this.owner(task));
    this.redoing.add(task.id);
    if (again) this.tell({ phase: "working" });
    this.mark(task.id, "fixing");
    const free = await this.sit(actor.id);
    actor.say = "";
    await this.walk(actor, seat(actor.id));
    await this.changes(actor, task);
    await this.review(actor, task);
    this.mark(task.id, "done");
    if (actor.id !== "lead") this.print("pass", actor.id, task.file, "lead");
    void this.walk(actor, seat(actor.id));
    free();
    this.redoing.delete(task.id);
    if (again && !this.finishing) await this.finish();
  }
  private async changes(actor: Actor, task: Task) {
    for (let note = this.notes[task.id]?.shift(); note; note = this.notes[task.id]?.shift()) await this.make(actor, task, "fix", { note });
  }

  /** Runs your own plan. */
  async lead(job: Job, agreed = false): Promise<void> {
    if (!spoken(job.lang)) await loadSpeech(job.lang).catch(() => {});
    this.agreed = agreed ? job : null;
    this.lang = job.lang;
    this.say("you", job.ask);
    return this.run(job.ask, false, job);
  }

  /** All it takes to go on with this job after the page has closed. */
  unfinished(): Kept | null {
    const { phase, plan, look, live, job, spends } = this.view;
    if (!plan || phase === "idle" || phase === "planning" || phase === "done") return null;
    const done = Object.fromEntries(plan.job.tasks.flatMap(({ id }) => { const output = this.papers[id]?.output; return plan.status[id] === "done" && output ? [[id, output]] : []; }));
    return { version: 1, look: look.id, lang: look.lang, real: live, asked: phase === "asking", job: plan.job, done, wishes: this.wishes, known: this.known, tier: plan.tier, maker: plan.maker, spends: spends.filter((spend) => spend.job === job) };
  }
  /** Goes on with one of those: what was done stays done. */
  async resume(kept: Kept): Promise<void> {
    const turned = this.setLook({ id: kept.look, lang: kept.lang });
    if (turned) await turned;
    if (!spoken(kept.job.lang)) await loadSpeech(kept.job.lang).catch(() => {});
    this.crew.resume?.(kept.job);
    this.lang = kept.job.lang;
    this.agreed = null;
    this.say("you", kept.job.ask.split("\n", 1)[0]);
    const { tasks } = kept.job;
    const run = this.run(kept.job.ask, false, kept.job, false, this.words.onward(tasks.filter(({ id }) => kept.done[id]).length, tasks.length));
    // The day has begun, but nobody has looked at the plan yet.
    this.kept = kept;
    this.tell({ spends: [...this.view.spends, ...kept.spends.map((spend) => ({ ...spend, id: `${this.count++}-kept`, job: this.view.job }))] });
    return run;
  }

  /** `same` keeps the bill going: the job was only asked again in other words. */
  private async run(ask: string, mayAsk = true, given: Job | null = null, same = false, say = this.words.start) {
    this.clear();
    this.given = given;
    this.kept = null;
    this.wanted = ask;
    this.begun = this.now;
    this.papers = {};
    for (const actor of this.actors) {
      const here = this.hired.has(actor.id);
      if (here && actor.hidden) Object.assign(actor, seat(actor.id), { face: "up" });
      actor.hidden = !here;
    }
    this.tell({ phase: "planning", plan: null, bars: [], lines: [], job: this.view.job + (same ? 0 : 1) });
    this.say("lead", say);
    try {
      await this.day(ask, mayAsk);
    } catch (error) {
      this.fail(error);
    }
  }

  private async day(ask: string, mayAsk: boolean) {
    const lead = this.actor("lead");
    const meeting = this.log("lead", "plan", "Making the task board");
    this.print("run", "lead", "split request.txt");
    const [job] = await Promise.all([this.given ?? this.from("lead", "plan", null, () => this.model("lead"), (signal, meter, model) => this.crew.plan(ask, this.lang, { ...model, mayAsk }, signal, meter)), ...this.team().map((actor) => this.walk(actor, MEETING[actor.id]))]);
    if ("question" in job) {
      meeting();
      this.goBack();
      this.open = ask;
      this.tell({ phase: "idle" });
      return this.say("lead", job.question);
    }

    // Whoever is off is replaced by someone of the same kind, then by anyone else but the checker.
    const stand = (task: Task): Role => {
      const workers = STAFF.filter(({ id, kind }) => kind !== "lead" && kind !== "review" && this.hired.has(id));
      if (this.hired.has(task.who)) return task.who;
      return (workers.find(({ kind }) => kind === kindOf(task.who)) ?? workers[0])?.id ?? "lead";
    };
    const owner = Object.fromEntries(job.tasks.map((task) => [task.id, stand(task)]));
    const plan: Plan = {
      job, owner,
      status: Object.fromEntries([...job.tasks.map((task) => task.id), FINAL].map((id) => [id, "todo" as const])),
      tier: Object.fromEntries(job.tasks.map((task) => [task.id, this.tierFor(task, owner[task.id])])),
      maker: Object.fromEntries(job.tasks.map(({ id }) => [id, this.view.makers[owner[id]]])),
    };
    const { kept } = this;
    this.kept = null;
    const had = kept?.done ?? {};
    if (kept) {
      const ready = ({ id }: Task) => !this.crew.live || this.view.ready.includes(kept.maker[id]);
      for (const task of job.tasks) {
        if (had[task.id]) plan.status[task.id] = "done";
        if (kept.tier[task.id]) plan.tier[task.id] = cheaper(kept.tier[task.id], this.view.models.lead);
        if (kept.maker[task.id] && ready(task)) plan.maker[task.id] = kept.maker[task.id];
        // Whoever starts over has to hear again what you asked for.
        if (!had[task.id] && kept.wishes[task.id]) this.notes[task.id] = [...kept.wishes[task.id]];
      }
      this.wishes = structuredClone(kept.wishes);
      this.known = Object.fromEntries(Object.entries(kept.known).filter(([id]) => had[id]));
    }
    this.papers = Object.fromEntries([...job.tasks.map((task) => task.id), FINAL].map((id) => [id, { draft: null, output: had[id] ?? null, missed: "" }]));
    lead.paper = true;
    this.tell({ plan });
    this.say("lead", job.plan, plan);
    for (const who of new Set(job.tasks.map((task) => task.who))) if (!this.hired.has(who)) this.say("lead", this.words.off(person(who).name, this.name(stand(job.tasks.find((task) => task.who === who)!))));
    if (!this.hired.has("review")) this.say("lead", this.words.unchecked);
    meeting();

    // Real agents cost money, so those ask all the same.
    if (this.askFirst && !skipsBoard(ask) && (!kept || kept.asked) && (this.agreed !== job || this.crew.live)) {
      // At 3 am nobody wants to click. The script starts by itself; real agents cost money and always wait.
      const alone = this.look.id === "night" && !this.crew.live;
      this.say("lead", alone ? "Sếp không nói gì là em chạy luôn đấy." : this.words.board(job.tasks.length));
      const yes = new Promise<void>((go) => { this.answer = go; });
      this.tell({ phase: "asking" });
      lead.say = this.look.said.ok;
      if (alone) void this.sleep(4).then(() => this.answer?.());
      else if (this.auto) void this.sleep(7).then(() => { if (this.auto) this.answer?.(); });
      await yes;
      this.answer = null;
      lead.say = "";
      this.say("lead", this.words.go);
    }
    // Your yes is seen at once: handing out the slips takes a moment longer.
    this.tell({ phase: "working" });
    const left = job.tasks.filter(({ id }) => !had[id]);
    for (const task of left) {
      if (owner[task.id] === "lead") this.print("note", "lead", this.look.said.takes(task.file));
      else this.print("pass", "lead", `${task.title} (${this.modelOf(task.id)})`, owner[task.id]);
      await this.sleep(0.45);
    }
    lead.paper = false;

    // Everybody at once, except where one piece needs another
    const finish = new Map<string, () => void>();
    const finished = new Map(job.tasks.map((task) => [task.id, new Promise<void>((go) => finish.set(task.id, go))]));
    for (const { id } of job.tasks) if (had[id]) finish.get(id)!();
    const owners = left.map(({ id }) => owner[id]);
    for (const actor of this.team()) if (!owners.includes(actor.id)) void this.walk(actor, seat(actor.id));
    let cups = 0;

    const doTask = async (task: Task) => {
      const actor = this.actor(owner[task.id]);
      const alone = owners.filter((id) => id === actor.id).length === 1;
      if (task.needs.length) {
        this.mark(task.id, "waiting");
        this.print("note", actor.id, this.look.said.waits(task.needs.map((id) => this.task(id).file)));
        const needed = Promise.all(task.needs.map((id) => finished.get(id)));
        if (alone) {
          const over = this.log(actor.id, "wait", "Waiting");
          Object.assign(actor, { mood: "waiting", waitsFor: [...new Set(task.needs.map((id) => person(owner[id]).name))].join(this.look.lang === "vi" ? " và " : " and ") });
          void this.walk(actor, COFFEE[cups++ % COFFEE.length]).then(() => { if (actor.waitsFor) void this.speak(actor, this.look.said.waiting(actor.waitsFor), 2.4); });
          await needed;
          Object.assign(actor, { mood: "", waitsFor: "", say: "" });
          over();
        } else await needed;
      }
      const free = await this.sit(actor.id);
      await this.walk(actor, seat(actor.id));
      this.mark(task.id, "doing");
      await this.make(actor, task, "work");
      await this.changes(actor, task);
      await this.review(actor, task);
      this.mark(task.id, "done");
      // Hand it straight to whoever was waiting for it.
      for (const next of job.tasks) if (next.needs.includes(task.id) && owner[next.id] !== actor.id) this.print("pass", actor.id, task.file, owner[next.id]);
      if (actor !== lead) this.print("pass", actor.id, task.file, "lead");
      finish.get(task.id)!();
      void this.walk(actor, seat(actor.id));
      free();
    };
    await Promise.all(left.map(doTask));
    await this.finish();
  }

  private queue = Promise.resolve();
  private waiting = 0;
  /** Stand in line, hand it over, hear what the checker says. */
  private async atChecker(actor: Actor, part: string, file: string, label: string, look: (signal: AbortSignal, meter: Meter, model: Model) => ReturnType<Crew["check"]>) {
    const reviewer = this.actor("review");
    actor.paper = true;
    const place = this.waiting++;
    const turn = this.queue;
    let next = () => {};
    this.queue = new Promise((go) => { next = go; });
    await this.walk(actor, line(place));
    const over = place ? this.log(actor.id, "wait", "Queueing for a check") : null;
    if (place) actor.mood = "waiting";
    await turn;
    over?.();
    actor.mood = "";
    await this.walk(actor, line(0));
    actor.paper = false;
    this.print("run", "review", `read ${file}`);
    const { problem, seen } = await this.busy(reviewer, "check", `Checking: ${label}`, this.look.said.checking, () => this.from("review", "check", part, this.checkModel, look));
    this.waiting--;
    if (problem) {
      this.print("bad", "review", `${file}: ${problem}`, actor.id);
      actor.mood = "fixing";
      await this.speak(reviewer, problem.length > 44 ? this.look.said.notYet : problem, 1.9);
    } else {
      this.print("ok", "review", `${file}: ${seen}`, actor.id);
      void this.speak(reviewer, this.look.said.good, 1);
    }
    next();
    return problem;
  }

  /** Sent back twice at most. After that it goes on your list as it is. */
  private async review(actor: Actor, task: Task) {
    const paper = this.papers[task.id];
    delete this.known[task.id];
    const brief = (model = this.checkModel()): Brief => ({ job: this.view.plan!.job, task, inputs: this.inputs(task), wishes: this.wishes[task.id] ?? [], ...model });
    if (!this.hired.has("review")) {
      // With nobody checking, the script knows what slipped through.
      if (!this.crew.live) paper.missed = (await this.once((signal) => this.crew.check(brief(), paper.output!, signal, () => {}))).problem ?? "";
      return;
    }
    for (let back = 0; ; back++) {
      this.mark(task.id, "checking");
      this.print("pass", actor.id, task.file, "review");
      const problem = await this.atChecker(actor, task.id, task.file, task.title, (signal, meter, model) => this.crew.check(brief(model), paper.output!, signal, meter));
      if (!problem) {
        if (!this.notes[task.id]?.length) return;
        // Something you asked for while it was being checked.
        this.mark(task.id, "fixing");
        await this.walk(actor, seat(actor.id));
        await this.changes(actor, task);
        continue;
      }
      if (back === 2) {
        this.known[task.id] = `${task.file}: ${problem}`;
        actor.mood = "";
        this.say("lead", this.words.stuck(task.file));
        return;
      }
      this.mark(task.id, "fixing");
      this.say("lead", this.words.back(task.file, problem, this.name(actor.id)));
      const { tier } = this.view.plan!;
      if (back === 1 && cheaper(above(tier[task.id]), this.view.models.lead) !== tier[task.id]) {
        this.setTier(task.id, above(tier[task.id]));
        this.print("note", actor.id, this.look.said.up(this.modelOf(task.id)));
        this.say("lead", this.words.raised(person(actor.id).name, this.modelOf(task.id)));
      }
      actor.paper = true;
      await this.walk(actor, seat(actor.id));
      actor.paper = false;
      await this.make(actor, task, "fix", { note: problem });
      actor.mood = "";
      void this.speak(actor, this.look.said.fixed, 1.2);
      await this.changes(actor, task);
    }
  }
  private checkModel = (): Model => ({ tier: this.view.plan!.job.careful && !this.picked.review ? this.view.models.lead : this.view.models.review, maker: this.view.makers.review });

  /** The lead puts the parts together, and the checker reads the result as if for the first time. */
  private async finish() {
    this.finishing = true;
    const lead = this.actor("lead");
    const { job } = this.view.plan!;
    const paper = this.papers[FINAL];
    // The sample puts the same words down every time, so yours are the ones to keep.
    const yours = paper.mine && !this.crew.live && paper.output?.type === "final" ? paper.output : null;
    paper.mine = Boolean(yours);
    const checked = this.hired.has("review");
    let known: string[] = [];
    let note: string | undefined;
    let back = 0;
    this.say("lead", this.words.merging);
    for (;;) {
      while (this.redoing.size) await this.sleep(0.2);
      const { edits } = this;
      this.tell({ phase: "merging" });
      this.mark(FINAL, note ? "fixing" : "doing");
      const parts: Parts = job.tasks.map((task) => ({ file: task.file, output: this.papers[task.id].output! }));
      known = Object.values(this.known);
      await this.walk(lead, seat("lead"));
      this.print("run", "lead", `merge ${parts.length} files`);
      paper.output = await this.busy(lead, note ? "fix" : "work", "Putting it together", this.look.said.merging, () =>
        this.from("lead", "merge", FINAL, () => this.model("lead"), (signal, meter, model) => {
          paper.draft = null;
          return this.crew.merge(job, parts, { ...model, known, note }, (draft) => { if (!signal.aborted) paper.draft = draft; }, signal, meter);
        }));
      paper.draft = null;
      if (yours) paper.output = { ...yours, review: (paper.output as Final).review };
      if (checked) {
        this.mark(FINAL, "checking");
        this.print("pass", "lead", this.look.said.result, "review");
        this.print("note", "review", this.look.said.fresh);
        const problem = await this.atChecker(lead, FINAL, this.look.said.result, "The result", (signal, meter, model) => this.crew.checkFinal(job, parts, paper.output as Final, { ...model, known }, signal, meter));
        lead.mood = "";
        if (problem && back < 2) { back++; note = problem; this.say("lead", this.words.back(this.look.said.result, problem, null)); continue; }
        if (problem) paper.output = { ...(paper.output as Final), review: [problem, ...(paper.output as Final).review] };
      }
      if (edits === this.edits && !this.redoing.size) break;
      note = undefined;
    }
    this.finishing = false;
    this.mark(FINAL, "done");
    lead.paper = true;
    this.say("lead", this.words.ready((paper.output as Final).review.length));
    this.tell({ phase: "done" });
    await this.walk(lead, DOOR);
    await this.speak(lead, this.look.said.here, 2.2);
    lead.paper = false;
    if (this.view.phase === "done") await this.walk(lead, seat("lead"));
  }
}
