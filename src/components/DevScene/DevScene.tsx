import { useEffect, useRef } from "react";
import { Volume2, VolumeX } from "lucide-react";
import type { DevWords } from "@/content/dev";
import { callOf, faceOf } from "@/dev/faces";
import { outfitOf } from "@/dev/clothes";
import { setSettings, settings, useSettings } from "@/dev/settings";
import { isOver, type Book } from "@/dev/store";
import { zoomNow } from "@/dev/zoom";
import { painted } from "@/lib/painted";
import { useCalm } from "@/dev/calm";
import { SHEETS } from "@/scene/world";
import { drawField, paintField, shapeOf, type Hand, type Shape } from "./field";

const CREW = ["hai", "ti", "teo", "tun", "bom"];
/** Milliseconds somebody may wait before he comes over. */
const LONG = 20_000;
/** Milliseconds between two pictures: while something moves, and while everybody sleeps. A picture costs work even when nothing happens in it, and one that nobody sees is not drawn at all. */
const LIVELY = 33, CALM = 1000;
const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = fail; image.src = src; });

/** Pixels of the screen for each pixel of the desk. */
const sharp = () => Math.min(4, (devicePixelRatio || 1) * zoomNow());

const handsOf = (book: Book | null): Hand[] => (book?.agents.length
  ? book.agents.slice(0, 6).map((agent) => ({ id: agent.id, face: faceOf(agent), name: agent.name, state: agent.state, outfit: outfitOf(settings(), agent.id) }))
  : CREW.map((id) => ({ id, face: faceOf({ id, role: "coder" }), name: callOf(id), state: "asleep" as const, outfit: outfitOf(settings(), id) })));

/** The field in the corner. What happens to the job happens here: a red test brings the whip, a long wait brings him over, and when it is done they rest. */
export function DevScene({ book, words, onPick }: { book: Book | null; words: DevWords; onPick?: (agent: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useCalm();
  const { sound } = useSettings();
  const now = useRef({ book, words, still, sound, onPick });
  now.current = { book, words, still, sound, onPick };

  const wake = useRef(() => {});
  // Whatever changes on the desk is in the next picture, also when that one was far away.
  useEffect(() => wake.current());

  useEffect(() => {
    const host = box.current, ink = canvas.current?.getContext("2d");
    if (!host || !ink) return;
    let live = true, naps = false, frame = 0, rest: ReturnType<typeof setTimeout> | undefined, last = 0, seen = false, drawn = "";
    let art: { night: typeof import("@/scene/night"); city: HTMLImageElement; dev: HTMLCanvasElement } | null = null;
    let shape: Shape | null = null, ground: HTMLCanvasElement | null = null;
    const boss = { x: 4, y: 4, face: "right" as "up" | "down" | "left" | "right", step: 0 };
    let hit = { to: "", at: -1e4 }, goal: { x: number; y: number; then?: () => void } | null = null;
    let says = { text: "", until: 0 }, stroll = 2000, turn = 0;
    // What happened before the page was open is no news.
    const old = () => (now.current.book?.log ?? []).reduce((most, { at, seq }) => (at < Date.now() - 1500 ? Math.max(most, seq) : most), 0);
    let heard = old(), job = now.current.book?.job.id;
    const waits = new Map<string, { state: string; at: number }>();
    const queue: { to: string; crack: boolean; text: string }[] = [];
    const pick = (all: string[]) => all[turn++ % all.length];
    const shout = (text: string, time: number, ms = 2600) => { says = { text, until: time + ms }; };

    const size = (hands: number) => {
      const dpr = sharp();
      const [w, h] = [host.clientWidth, host.clientHeight];
      if (!w || !h) return;
      [canvas.current!.width, canvas.current!.height] = [Math.round(w * dpr), Math.round(h * dpr)];
      ink.setTransform(dpr, 0, 0, dpr, 0, 0);
      ink.imageSmoothingEnabled = false;
      shape = shapeOf(w, h, hands);
      ground = paintField(shape);
      boss.x = Math.min(boss.x, shape.wide - 1.5); boss.y = (shape.spots[0].y + shape.spots.at(-1)!.y) / 2 + 0.25;
      drawn = `${w} ${h} ${dpr} ${hands}`;
    };
    /** He walks along the path between the two rows, and stops next to them. */
    const come = (n: number, then?: () => void) => { const spot = shape!.spots[n]; const aisle = (shape!.spots[0].y + shape!.spots.at(-1)!.y) / 2 + 0.25; goal = { x: Math.max(0.2, Math.min(shape!.wide - 1.2, spot.x + (spot.x > shape!.wide / 2 ? -1.5 : 1.5))), y: aisle, then }; };

    const listen = (time: number, hands: Hand[]) => {
      const { book, words: { scene } } = now.current;
      if (book?.job.id !== job) { job = book?.job.id; heard = old(); waits.clear(); queue.length = 0; }
      for (const line of book?.log ?? []) {
        if (line.seq <= heard) continue;
        heard = line.seq;
        const { body, agent } = line;
        if (body.kind === "run" && body.run.state === "failed" && body.run.test && agent) queue.push({ to: agent, crack: true, text: pick(scene.red) });
        if (body.kind === "review" && !body.review.passed) { const to = book!.plan?.parts.find(({ id }) => id === body.review.part)?.agent; if (to) queue.push({ to, crack: true, text: pick(scene.back) }); }
        if (body.kind === "job" && ["ready", "accepted"].includes(body.job.state)) { queue.length = 0; shout(scene.merged, time, 5000); }
      }
      if (book && !isOver(book) && book.job.state !== "ready") for (const { id, state } of hands) {
        const known = waits.get(id);
        if (known?.state !== state) { waits.set(id, { state, at: time }); continue; }
        if (!["waiting", "asking"].includes(state) || time - known.at < LONG || queue.length || goal) continue;
        known.at = time;
        // When they wait for you it is not them he turns to.
        queue.push({ to: id, crack: false, text: state === "asking" || book.job.state === "approval" ? pick(scene.you) : pick(scene.slow) });
        break;
      }
    };

    const draw = (time: number) => {
      const { book, still, sound } = now.current;
      const resting = book?.job.state === "ready" || book?.job.state === "accepted" || !book;
      const calm = !seen || !art || document.hidden || still || (resting && !goal && !queue.length && !says.text && time - hit.at > 620);
      naps = calm;
      if (seen && art && !document.hidden) rest = setTimeout(() => { frame = requestAnimationFrame(draw); }, (calm ? CALM : LIVELY) - 8);
      const delta = Math.min(100, time - (last || time));
      if (!seen || !art || document.hidden) { last = time; return; }
      const hands = handsOf(book);
      if (drawn !== `${host.clientWidth} ${host.clientHeight} ${sharp()} ${hands.length}`) size(hands.length);
      if (!shape || !ground) return;
      listen(time, hands);
      last = time;
      const swing = Math.min(1, (time - hit.at) / 620);
      if (time > says.until) says.text = "";
      const next = swing >= 1 && !goal ? queue.shift() : undefined;
      if (next) {
        const n = hands.findIndex(({ id }) => id === next.to);
        if (n >= 0) come(n, () => { boss.face = shape!.spots[n].x < boss.x ? "left" : "right"; if (next.crack) { hit = { to: next.to, at: time }; if (sound) art!.night.playCrack(); } shout(next.text, time + (next.crack ? 620 : 0)); });
      }
      if (goal && swing >= 1) {
        const far = goal.x - boss.x, step = still ? Infinity : (goal.then ? 0.0052 : 0.0018) * delta;
        boss.y += Math.max(-step, Math.min(step, goal.y - boss.y));
        if (Math.abs(far) <= step) { boss.x = goal.x; boss.step = 0; const { then } = goal; goal = null; then?.(); }
        else { boss.face = far > 0 ? "right" : "left"; boss.x += Math.sign(far) * step; boss.step += delta * (goal.then ? 0.014 : 0.006); }
      } else if (!goal && !resting && !still && (stroll -= delta) < 0) { stroll = 2500 + (turn % 3) * 900; goal = { x: 0.4 + ((turn++ * 0.37) % 1) * (shape.wide - 1.8), y: boss.y }; }
      if (resting && !goal && swing >= 1) boss.face = "down";
      const shown = resting && book ? hands.map((hand) => ({ ...hand, state: hand.state === "stopped" ? hand.state : hand.state === "done" ? "done" as const : "asleep" as const })) : hands;
      drawField(ink, art.city, art.dev, ground, { shape, hands: shown, boss, swing: still && swing < 1 ? 0.6 : swing, struck: hands.findIndex(({ id }) => id === hit.to && swing < 1), says: says.text, asleep: resting, time, still });
    };

    wake.current = () => { if (!live || !naps) return; naps = false; clearTimeout(rest); cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
    const up = () => wake.current();

    const click = (event: MouseEvent) => {
      if (!shape) return;
      const { left, top } = host.getBoundingClientRect();
      const cell = 16 * shape.scale * zoomNow();
      const [x, y] = [(event.clientX - left) / cell - 0.5, (event.clientY - top) / cell];
      const n = shape.spots.findIndex((spot) => Math.hypot(spot.x - x, spot.y - y) < 1.2);
      const hand = handsOf(now.current.book)[n];
      if (!hand) return;
      if (!now.current.book?.files[hand.id]) queue.push({ to: hand.id, crack: true, text: pick(now.current.words.scene.slow) }), up();
      else now.current.onPick?.(hand.id);
    };
    host.addEventListener("click", click);
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; up(); });
    document.addEventListener("visibilitychange", up);
    watch.observe(host);
    void painted().then(() => Promise.all([import("@/scene/night"), load(SHEETS.city)])).then(([night, city]) => { if (live) { art = { night, city, dev: night.dressDev(city) }; up(); } }, () => { /* No pictures, and the rest of the desk works all the same. */ });
    frame = requestAnimationFrame(draw);
    return () => { live = false; clearTimeout(rest); cancelAnimationFrame(frame); watch.disconnect(); document.removeEventListener("visibilitychange", up); host.removeEventListener("click", click); };
  }, []);

  const { scene } = words;
  const Loud = sound ? Volume2 : VolumeX;
  return (
    <div ref={box} className="dev-scene relative h-full overflow-hidden bg-[var(--t1)]">
      <canvas ref={canvas} role="img" aria-label={scene.label} className="absolute inset-0 size-full" />
      <button type="button" aria-pressed={sound} onClick={(event) => { event.stopPropagation(); setSettings({ sound: !sound }); }} title={sound ? scene.quiet : scene.loud} aria-label={sound ? scene.quiet : scene.loud} className="icon absolute top-0.5 left-0.5 bg-[#0b0f2299]"><Loud size={13} /></button>
    </div>
  );
}
