import { open, route, type Spot } from "../../scene/world";
import { person, type Role } from "../staff";
import type { Boss } from "../../scene/night";
import type { Actor } from "./types";
import { Floor } from "./Floor";

/** Why somebody gets a visit, and what the developer shouts on the way there. */
type Why = "fixing" | "waiting" | "busy";
const SHOUTS: Record<Why, string[]> = { fixing: ["Lại sai à?", "Ai duyệt cái này?"], waiting: ["Đứng đó làm gì?", "Rảnh thế à?"], busy: ["Nhanh lên!", "Xong chưa?", "9 giờ demo rồi!"] };
/** Where he hangs about in between. */
const BEAT: Spot[] = [{ x: 9, y: 6 }, { x: 11, y: 7 }, { x: 6, y: 4 }, { x: 11, y: 5 }];

/** Hurrying people, in every look: the strike, the treat, and the developer with the whip at three in the morning. */
export abstract class Whip extends Floor {
  sound = true;
  protected grumbled = 0;
  protected pushes = 0;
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
  protected strike() {
    this.rate = 0;
    for (const actor of this.team()) actor.say = actor.id === "lead" ? this.look.strike[0] : this.look.strike[1];
    this.tell({ striking: true });
    this.say("lead", this.words.strike);
  }

  /** The developer with the whip. Runs on real time, whatever the office clock does. */
  boss: Boss = { x: 9, y: 6, face: "right", step: 0 };
  protected bossPath: Spot[] = [];
  bossSays = "";
  protected aim: { id: Role; why: Why } | null = null;
  protected stroll = 0;
  /** Cracks in this job, when each of them last had one, and whether the tokens have run out once. */
  protected cracks = 0;
  protected lastHit: Partial<Record<Role, number>> = {};
  protected spent = false;
  protected bossTimer = 0;
  protected shout(text: string, seconds: number) { this.bossSays = text; this.bossTimer = seconds; }

  protected why(actor: Actor): Why { return actor.mood === "fixing" ? "fixing" : actor.mood === "waiting" ? "waiting" : "busy"; }
  /** Mistakes first, then whoever stands about, then whoever has been left alone the longest. */
  protected pick(): Role | null {
    const now = performance.now();
    const order: Why[] = ["fixing", "waiting", "busy"];
    const [first] = this.team()
      .filter((actor) => actor.id !== "lead" && (actor.mood || actor.busy) && now - (this.lastHit[actor.id] ?? -1e6) > 7000)
      .sort((a, b) => order.indexOf(this.why(a)) - order.indexOf(this.why(b)) || (this.lastHit[a.id] ?? 0) - (this.lastHit[b.id] ?? 0));
    return first?.id ?? null;
  }
  protected chase(id: Role) {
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
  protected answerTo(actor: Actor, why: Why) {
    if (why === "waiting") return actor.waitsFor ? `Em chờ ${actor.waitsFor} mà!` : `Em chờ ${person("review").name} review!`;
    return why === "fixing" ? "Bạn hoàn toàn đúng!" : this.look.grumbles[this.grumbled % this.look.grumbles.length];
  }

  protected walkBoss(dt: number) {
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
      if (this.sound && navigator.userActivation?.hasBeenActive) void import("../../scene/night").then(({ playCrack }) => playCrack(), () => {});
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
  protected beat = 0;

  treat() {
    const { striking } = this.view;
    this.rate = 1;
    this.pushes = 0;
    this.tell({ striking: false });
    for (const actor of this.team()) { actor.say = ""; void this.speak(actor, actor.id === "review" ? this.look.thanks[0] : this.look.thanks[1], 1.8); }
    if (striking) this.say("lead", this.words.treated);
  }
}
