import { DOOR, route, seat, type Spot } from "../../scene/world";
import { MAKERS, STAFF, named, person, type Maker, type Role, type Tier } from "../staff";
import { newFilm } from "../film";
import type { Lang, Task } from "../jobs";
import { keptCap } from "../cap";
import { firstLook, lookOf, type Look } from "../../content/looks";
import { speech } from "../../content/speech";
import type { Words } from "../../content/words";
import type { Actor, Bar, Line, Status, Plan, Message, View, Paper } from "./types";

/** main.tsx has fetched this one before anything is drawn. */
function opening(): Look {
  const { id, lang } = firstLook();
  const look = lookOf(id, lang) ?? lookOf("office", "en");
  if (!look) throw Error("The look has to be there before the page: loadLook(firstLook())");
  return named(look);
}

const SPEED = 4.2;

/** The room and everybody in it: where they stand, what they say, and the clock they live by. What happened is told to the page from here. */
export abstract class Floor {
  actors: Actor[] = STAFF.map(({ id }) => this.newActor(id, seat(id)));
  /** Messages in flight, drawn across the floor. */
  links: { from: Role; to: Role; at: number }[] = [];
  /** Changes many times a second, so it is read by whoever shows it and not sent round as news. */
  papers: Record<string, Paper> = {};
  /** Every version of them, to look at the run again. */
  film = newFilm();
  hired = new Set<Role>(STAFF.map(({ id }) => id));
  rate = 1;
  still = false;
  now = 0;
  protected sleep = (seconds: number) => new Promise<void>((go) => { this.waits.push({ at: this.now + seconds, go }); });
  view: View = { phase: "idle", plan: null, bars: [], time: 0, lines: [], away: [], live: false, look: opening(), striking: false, paused: false, spends: [], job: 0, stuck: [], cap: keptCap(), back: null, ready: MAKERS, makers: Object.fromEntries(STAFF.map(({ id }) => [id, "claude"])) as Record<Role, Maker>, models: Object.fromEntries(STAFF.map(({ id, tier }) => [id, tier])) as Record<Role, Tier>, chat: [] };
  onView: (view: View) => void = () => {};
  protected count = 0;
  protected begun = 0;
  protected lang: Lang = "en";
  protected waits: { at: number; go: () => void }[] = [];
  protected movers = new Map<Actor, { path: Spot[]; go: () => void }>();

  private newActor(id: Role, { x, y }: Spot): Actor { return { id, x, y, face: "up", step: 0, hidden: false, paper: false, say: "", busy: "", done: 0, mood: "", waitsFor: "" }; }
  /** Somebody new comes in by the door, or was here all along. */
  protected enter(id: Role, from: Spot = DOOR) {
    if (this.actors.some((actor) => actor.id === id)) return;
    const actor = this.newActor(id, from);
    this.actors.push(actor);
    this.hired.add(id);
    if (from === DOOR) void this.walk(actor, seat(id));
  }
  protected leave(id: Role) {
    const actor = this.actor(id);
    this.actors = this.actors.filter((one) => one !== actor);
    this.hired.delete(id);
    this.movers.delete(actor);
    this.links = this.links.filter(({ from, to }) => from !== id && to !== id);
  }

  actor = (id: Role) => this.actors.find((item) => item.id === id)!;
  protected tell(change: Partial<View> = {}) {
    this.view = { ...this.view, ...change, time: this.clock };
    this.onView(this.view);
  }
  protected print(kind: Line["kind"], who: Role, text: string, to?: Role) {
    if (to) this.links = [...this.links.filter((link) => this.now - link.at < 2), { from: who, to, at: this.now }];
    this.tell({ lines: [...this.view.lines.slice(-200), { id: this.count++, at: this.clock, kind, who, to, text }] });
  }
  protected say(from: Message["from"], text: string, plan?: Plan) {
    this.tell({ chat: [...this.view.chat.slice(-60), { id: this.count++, from, text, plan }] });
  }
  protected get words(): Words { return named({ ...speech(this.lang).words, ...(this.lang === "vi" ? this.look.words : {}) }); }
  get look() { return this.view.look; }
  /** Office seconds since the job came in. */
  get clock() { return this.now - this.begun; }

  /** Holds everybody where they are, so there is time to read. Real answers still come in and wait. */
  pause(on: boolean) { this.tell({ paused: on }); }

  /** Runs beside everything else, in the look that has somebody for it. */
  protected walkBoss(_seconds: number) {}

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

  protected walk = (actor: Actor, to: Spot) => new Promise<void>((go) => { this.movers.set(actor, { path: route(actor, to), go }); });
  protected async speak(actor: Actor, text: string, seconds = 1.8) {
    actor.say = text;
    await this.sleep(seconds);
    if (actor.say === text) actor.say = "";
  }
  protected team = () => this.actors.filter((actor) => this.hired.has(actor.id));
  protected goBack() {
    for (const actor of this.actors) { actor.hidden = !this.hired.has(actor.id); if (!actor.hidden) void this.walk(actor, seat(actor.id)); }
  }
  protected mark(id: string, status: Status) {
    const old = this.view.plan!;
    this.film.marks.push({ at: this.clock, id, status });
    this.board({ ...old, status: { ...old.status, [id]: status } });
  }
  /** The chat shows the same board, so both change together. */
  protected board(plan: Plan) {
    const old = this.view.plan;
    this.tell({ plan, chat: this.view.chat.map((item) => (item.plan === old ? { ...item, plan } : item)) });
  }
  protected log(who: Role, kind: Bar["kind"], label: string) {
    const bar: Bar = { who, kind, label, from: this.clock, to: null };
    this.tell({ bars: [...this.view.bars, bar] });
    return () => { bar.to = this.clock; this.tell({ bars: [...this.view.bars] }); };
  }
  protected task = (id: string) => this.view.plan!.job.tasks.find((task) => task.id === id)!;
  protected owner = (task: Task): Role => this.view.plan!.owner[task.id];
  /** Null when it is the lead, who says “I”. */
  protected name = (id: Role) => (id === "lead" ? null : person(id).name);
}
