import { makerName, STAFF, dropOwn, freeDesk, mentioned, named, person, putOwn, recall, rename, type Own, type OwnId, type Role } from "../staff";
import { seat } from "../../scene/world";
import type { Job } from "../jobs";
import type { Crew } from "../crew";
import { loadLook, lookOf, type Look } from "../../content/looks";
import { loadSpeech, spoken } from "../../content/speech";
import type { Kept } from "../kept";
import { intentOf, langOf, makerIn, renameOf, retries, tierOf } from "../../content/words";
import { PREPARED } from "./prepared";
import { Work } from "./Work";

/** Moves the people about while a crew does the thinking. Every wait is in office time, so it can be sped up or thrown away. */
export class Director extends Work {
  constructor() {
    super();
    recall();
    for (const { id } of STAFF) this.enter(id, seat(id));
    this.settle();
    const { look } = this.view;
    this.lang = look.lang;
    this.view = { ...this.view, chat: [{ id: -1, from: "lead", text: look.hello }] };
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

  /** Somebody new comes in, or somebody you added gets other work. Who it is when it worked, null when the name is taken or both desks are. */
  put(own: Omit<Own, "id">, id: OwnId | undefined = freeDesk()): OwnId | null {
    if (!id || !putOwn({ ...own, id })) return null;
    const known = this.actors.some((actor) => actor.id === id);
    this.enter(id);
    this.settle();
    this.fresh();
    if (!known) this.say("lead", this.words.joins(own.name));
    return id;
  }
  /** Lets somebody you added go for good. Their work stays; what they had not finished goes to somebody else. */
  drop(id: OwnId) {
    const { plan, phase } = this.view;
    const busy = phase === "planning" || (phase !== "idle" && phase !== "done" && Object.values(plan?.owner ?? {}).includes(id));
    if (busy) this.setHired(id, false);
    else this.say("lead", this.words.leaves(person(id).name));
    this.leave(id);
    dropOwn(id);
    delete this.picked[id];
    delete this.chosen[id];
    const now = this.view.plan;
    if (now) this.board({ ...now, owner: Object.fromEntries(now.job.tasks.map((task) => [task.id, now.owner[task.id] === id ? this.stand(task) : now.owner[task.id]])) });
    this.tell({ away: this.view.away.filter((one) => one !== id) });
    this.settle();
    this.fresh();
  }
  /** Everything on the page that says a name says it again. */
  private fresh() { this.tell({ look: named(lookOf(this.look.id, this.look.lang) ?? this.look) }); }

  /** Another name for someone, everywhere at once. False when it is taken. */
  rename(id: Role, name: string) {
    const done = rename(id, name);
    if (done) this.fresh();
    return done;
  }

  /** The look that was asked for last, in case another one is still on its way. */
  protected turning: Pick<Look, "id" | "lang"> | null = null;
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

  setCrew(crew: Crew) {
    this.stop();
    this.crew = crew;
    this.tell({ live: crew.live });
    this.settle();
  }

  /** Yes to the board. */
  approve() {
    if (this.answer) this.answer();
    else this.say("lead", this.words.nothing);
  }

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
    if (intent === "yes" && stuck.some(({ capped }) => capped)) return this.allowMore();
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
}
