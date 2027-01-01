import { below, cheaper, makerName, type Maker, type Model, type Role, type Tier } from "../staff";
import { onCall, type Crew } from "../crew";
import type { Meter, Spend, Step } from "../cost";
import { modelId } from "../cost";
import { keepCap, limitText, spentOn } from "../cap";
import { capWords } from "../../content/cap";
import { Trouble } from "../trouble";
import type { Stuck } from "./types";
import { PREPARED } from "./prepared";
import { Whip } from "./Whip";

/** Gets an answer out of a model, whatever it takes, and never for more money than you allowed. */
export abstract class Calls extends Whip {
  protected played: Crew | null = null;
  readonly script: Crew = onCall(false, async () => (this.played ??= (await PREPARED.load()).scriptCrew(this.sleep, () => this.now)));
  crew: Crew = this.script;
  protected calls = new AbortController();
  /** Real seconds before the same maker is asked again, one for each extra try. */
  patience = [2, 6];
  /** Real seconds between tries once nobody could do it. After the last one it waits for you. */
  later = [30, 60, 120, 300, 600, 900];
  /** Makers that are out, and until when, so nobody else wastes a call on them. */
  protected down = new Map<Maker, number>();
  /** The biggest model that the key of a maker gets, where it turned out to be less than all of them. */
  protected reach = new Map<Maker, Tier>();
  protected within = (maker: Maker, tier: Tier) => cheaper(tier, this.reach.get(maker) ?? "opus");
  /** How to get everything that is stuck going again. */
  protected wakes = new Map<number, () => void>();
  /** What you allowed on top of the limit, for one job. */
  protected extra = { job: 0, usd: 0 };
  /** What the lead has already said about who steps in. */
  protected told = new Set<string>();
  protected connected: readonly Maker[] = [];
  /** Puts one question to the crew on somebody’s bill. What was used stays on it, also when the job is dropped. */
  protected bill(who: Role, step: Step, part: string | null): Meter {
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
  protected once<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const { signal } = this.calls;
    return new Promise((done, fail) => { work(signal).then((value) => { if (!signal.aborted) done(value); }, (error) => { if (!signal.aborted) fail(error); }); });
  }
  /** Real time, unlike `sleep`: a maker does not recover faster because the office does. */
  protected rest = (seconds: number, signal = this.calls.signal) => new Promise<void>((go) => {
    const timer = setTimeout(go, seconds * 1000);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  });
  /**
   * Gets one answer, whatever it takes: the same maker again, then another one that is connected, then waiting until something changes.
   * Only this piece of work waits. Every try gets a line of its own on the bill, because every try may cost money.
   */
  protected async from<T>(who: Role, step: Step, part: string | null, wanted: () => Model, work: (signal: AbortSignal, meter: Meter, model: Model) => Promise<T>): Promise<T> {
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
          const size = this.within(maker, tier);
          show(usual);
          // Every single call passes here, so nobody spends more without a yes.
          while (this.isCapped()) {
            const reason = capWords(this.lang).reached(limitText(this.limit!, this.lang));
            if (step === "talk") throw new Trouble(reason, { all: true });
            show(this.words.waiting);
            await this.hold({ id, who, part, step, reason, next: null, capped: true }, held);
            held = true;
            show(usual);
          }
          try {
            const value = await go({ maker, tier: size });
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
          if (last.hint.size && maker !== "other" && size !== "haiku") {
            this.shrink(who, step, maker, size);
            n = -1;
            continue;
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
  protected hold(stuck: Stuck, known: boolean): Promise<boolean> {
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
  /** Works out again who has which model. */
  protected abstract settle(): void;
  /** The key does not get a model of this size, so from now on nobody asks for it. */
  protected shrink(who: Role, step: Step, maker: Maker, tier: Tier) {
    if (this.within(maker, tier) !== tier) return;
    const to = below(tier);
    this.reach.set(maker, to);
    this.settle();
    const words = this.words.smaller(modelId({ maker, tier }), modelId({ maker, tier: to }));
    this.print("note", who, words);
    if (step !== "talk") this.say("lead", words);
  }
  /** Somebody else’s model takes over. For a part that stays so, and the board shows it. */
  protected stepsIn(who: Role, step: Step, part: string | null, from: Maker, to: Maker) {
    this.give(step, part, to);
    const words = this.words.stepsIn(makerName(from, this.lang), makerName(to, this.lang));
    this.print("note", who, words);
    if (step === "talk" || this.told.has(`${from} ${to}`)) return;
    this.told.add(`${from} ${to}`);
    this.say("lead", words);
  }
  protected give(step: Step, part: string | null, maker: Maker) {
    const { plan } = this.view;
    if (plan && part && (step === "make" || step === "fix") && plan.maker[part] !== maker) this.board({ ...plan, maker: { ...plan.maker, [part]: maker } });
  }
  /** How far the job on the floor may go, with what you added to it. */
  get limit() { const { cap, job } = this.view; return cap === null ? null : cap + (this.extra.job === job ? this.extra.usd : 0); }
  protected isCapped() { const { limit } = this; return limit !== null && this.crew.live && spentOn(this.view.spends, this.view.job) >= limit; }
  /** Another limit, from now on and for the job on the floor. */
  setCap(cap: number | null) {
    keepCap(cap);
    this.tell({ cap });
    if (this.view.stuck.some(({ capped }) => capped) && !this.isCapped()) this.retry();
  }
  /** As much again for this job only. */
  allowMore() {
    const { cap, job } = this.view;
    if (cap === null) return;
    const spent = spentOn(this.view.spends, job);
    // One yes has to be enough to go on, however far the last calls went above it.
    do this.extra = { job, usd: (this.extra.job === job ? this.extra.usd : 0) + cap }; while (this.limit! <= spent);
    this.say("lead", capWords(this.lang).given(limitText(this.limit!, this.lang)));
    this.retry();
  }
  /** Try everything that is stuck again, now. */
  retry() {
    this.down.clear();
    for (const wake of [...this.wakes.values()]) wake();
  }
  /** Is this part waiting for a model? Then it can still be given another one. */
  held = (part: string) => this.view.stuck.some((item) => item.part === part && (item.step === "make" || item.step === "fix"));
}
