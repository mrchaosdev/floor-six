import { COFFEE, DOOR, MEETING, line, seat } from "../../scene/world";
import { above, cheaper, isOwn, person, workers, type Model, type Role } from "../staff";
import { newFilm } from "../film";
import { kindOf, sourcesOf, type Final, type Job, type Task } from "../jobs";
import type { Brief, Crew, Parts } from "../crew";
import type { Meter } from "../cost";
import { sourceWords } from "../../content/sources";
import type { Kept } from "../kept";
import { skipsBoard } from "../../content/words";
import { FINAL, type Actor, type Bar, type Plan } from "./types";
import { Models } from "./Models";

/** One job from the split to the result: making, checking, sending back and putting it together. */
export abstract class Work extends Models {
  /** Show the board and wait for a yes before anyone starts. */
  askFirst = true;
  /** Nobody has touched the page: the demo says yes to itself after a while. */
  auto = false;
  protected answer: (() => void) | null = null;
  /** What you asked to change, by task: still to do, and everything so far. */
  protected notes: Record<string, string[]> = {};
  protected wishes: Record<string, string[]> = {};
  protected redoing = new Set<string>();
  /** Counts your changes, so the result is put together again when one comes in late. */
  protected edits = 0;
  protected finishing = false;
  /** Parts that never got past the checker. */
  protected known: Record<string, string> = {};
  /** A plan you made yourself, which the lead takes as it is. */
  protected given: Job | null = null;
  /** The job you already said yes to, before it got here. */
  protected agreed: Job | null = null;
  /** A job from before the page closed, until it is on the floor again. */
  protected kept: Kept | null = null;
  /** What the lead is splitting right now. */
  protected wanted = "";
  /** A request the lead has a question about. */
  protected open: string | null = null;
  protected desks = new Map<Role, Promise<void>>();

  /** Drops whatever was going on. Old promises are never answered, so old plans just stop. */
  protected clear() {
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
  protected fail(error: unknown) {
    const { plan } = this.view;
    this.clear();
    this.goBack();
    this.tell({ phase: "idle", bars: this.view.bars.map((bar) => (bar.to === null ? { ...bar, to: this.clock } : bar)) });
    for (const id of Object.keys(plan?.status ?? {})) if (plan!.status[id] !== "done") this.mark(id, "todo");
    this.say("lead", this.words.failed(error instanceof Error ? error.message : String(error)));
  }
  /** Someone sits down and works until the crew has an answer. */
  protected async busy<T>(actor: Actor, kind: Bar["kind"], label: string, text: string, work: (progress: (done: number) => void) => Promise<T>): Promise<T> {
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
  protected async sit(id: Role) {
    const before = this.desks.get(id);
    let free = () => {};
    this.desks.set(id, new Promise((go) => { free = go; }));
    await before;
    return free;
  }
  protected make(actor: Actor, task: Task, kind: "work" | "fix", change?: { note: string }) {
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
    ).then((output) => { paper.output = output; paper.draft = null; this.film.papers.push({ at: this.clock, id: task.id, output }); });
  }
  protected inputs = (task: Task) => task.needs.flatMap((id) => { const { output } = this.papers[id]; return output ? [{ file: this.task(id).file, output }] : []; });

  /** Drops the job and sends everyone back to their desk. */
  protected stop() {
    this.clear();
    this.goBack();
    this.papers = {};
    this.tell({ phase: "idle", plan: null, bars: [], lines: [] });
  }

  /** Passes a wish on to one person. Everybody else keeps going. */
  protected change(task: Task, note: string) {
    const owner = this.owner(task);
    this.say("lead", this.words.passed(this.name(owner), task.file));
    if (owner !== "lead") this.print("pass", "lead", `“${note}”`, owner);
    (this.wishes[task.id] ??= []).push(note);
    (this.notes[task.id] ??= []).push(note);
    this.edits++;
    // Unfinished work picks the note up by itself.
    if (this.view.plan!.status[task.id] === "done" && !this.redoing.has(task.id)) void this.redo(task).catch((error) => this.fail(error));
  }

  protected async redo(task: Task) {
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
  protected async changes(actor: Actor, task: Task) {
    for (let note = this.notes[task.id]?.shift(); note; note = this.notes[task.id]?.shift()) await this.make(actor, task, "fix", { note });
  }

  /** `same` keeps the bill going: the job was only asked again in other words. */
  protected async run(ask: string, mayAsk = true, given: Job | null = null, same = false, say = this.words.start) {
    this.clear();
    this.given = given;
    this.kept = null;
    this.wanted = ask;
    this.begun = this.now;
    this.papers = {};
    this.film = newFilm();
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

  /** Who does this part. Whoever is off is replaced by someone of the same kind, then by anyone else but the checker. */
  protected stand(task: Task): Role {
    const here = workers().filter(({ id }) => this.hired.has(id));
    if (here.some(({ id }) => id === task.who)) return task.who;
    return (here.find(({ kind }) => kind === kindOf(task.who)) ?? here[0])?.id ?? "lead";
  }
  /** The prepared jobs do not know the people you added, so each of those takes one part of their kind, from whoever has the most. A plan of your own says itself who does what, and so does a real lead. */
  private share({ tasks }: Job, owner: Record<string, Role>): Task[] {
    if (this.crew.live || tasks.some(({ id }) => id.startsWith("own-"))) return [];
    return workers().filter(({ id }) => isOwn(id) && this.hired.has(id)).flatMap(({ id, kind }) => {
      const load = (who: Role) => tasks.filter((task) => owner[task.id] === who).length;
      const [task] = tasks.filter((one) => kindOf(one.who) === kind && !isOwn(owner[one.id])).reverse().sort((a, b) => load(owner[b.id]) - load(owner[a.id]));
      if (!task) return [];
      owner[task.id] = id;
      return [task];
    });
  }

  protected async day(ask: string, mayAsk: boolean) {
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

    const owner: Record<string, Role> = Object.fromEntries(job.tasks.map((task) => [task.id, this.stand(task)]));
    const given = this.share(job, owner);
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
    // Somebody you let go for good is not coming back, so nobody asks after them.
    for (const who of new Set(job.tasks.map((task) => task.who))) if (!this.hired.has(who) && workers().some(({ id }) => id === who)) this.say("lead", this.words.off(person(who).name, this.name(this.stand(job.tasks.find((task) => task.who === who)!))));
    for (const { id, file } of given) this.say("lead", this.words.gives(person(owner[id]).name, file));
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

  protected queue = Promise.resolve();
  protected waiting = 0;
  /** Stand in line, hand it over, hear what the checker says. */
  protected async atChecker(actor: Actor, part: string, file: string, label: string, look: (signal: AbortSignal, meter: Meter, model: Model) => ReturnType<Crew["check"]>) {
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
      this.film.backs.push({ at: this.clock, id: part, problem });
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
  protected async review(actor: Actor, task: Task) {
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

  /** The lead puts the parts together, and the checker reads the result as if for the first time. */
  protected async finish() {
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
      this.film.papers.push({ at: this.clock, id: FINAL, output: paper.output! });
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
    // Nobody can look up what rests on nothing, so that is the customer’s to check, wherever the result goes.
    const bare = this.crew.live ? job.tasks.filter(({ id }) => !sourcesOf(job, id).length).map(({ file }) => file) : [];
    if (bare.length) paper.output = { ...(paper.output as Final), review: [...(paper.output as Final).review, sourceWords(job.lang).review(bare.join(", "))] };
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
