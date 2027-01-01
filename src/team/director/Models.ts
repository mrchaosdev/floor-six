import { MAKERS, STAFF, cheaper, person, type Maker, type Model, type Role, type Tier } from "../staff";
import type { Task } from "../jobs";
import { modelId } from "../cost";
import { Calls } from "./Calls";

/** Who works with which model. */
export abstract class Models extends Calls {
  /** Models you picked for a person. The lead’s own choice comes second. */
  protected picked: Partial<Record<Role, Tier>> = {};
  protected chosen: Partial<Record<Role, Maker>> = {};
  protected modelOf = (id: string) => { const { tier, maker } = this.view.plan!; return modelId({ tier: tier[id], maker: maker[id] }); };
  /** Which makers there is a key for. Whoever worked with another one moves to the first that is. */
  connect(makers: readonly Maker[]) {
    this.connected = makers;
    // It may be another key.
    this.reach.clear();
    this.settle();
    this.retry();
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
  protected settle() {
    const lead = this.picked.lead ?? person("lead").tier;
    const ready = this.crew.live ? this.connected : MAKERS;
    const maker = (id: Role) => [this.chosen[id] ?? "claude"].find((it) => ready.includes(it)) ?? ready[0] ?? "claude";
    const old = this.view;
    this.tell({
      ready,
      models: Object.fromEntries(STAFF.map((item) => [item.id, this.within(maker(item.id), cheaper(this.picked[item.id] ?? item.tier, lead))])) as Record<Role, Tier>,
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
  protected tierFor = (task: Task, owner: Role) => this.within(this.view.makers[owner], cheaper(this.picked[owner] ?? task.tier ?? this.view.models[owner], this.picked.lead ?? person("lead").tier));
  protected checkModel = (): Model => ({ tier: this.view.plan!.job.careful && !this.picked.review ? this.view.models.lead : this.view.models.review, maker: this.view.makers.review });
}
