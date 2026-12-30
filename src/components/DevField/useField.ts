import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { DevWords } from "@/content/dev";
import { settings } from "@/dev/settings";
import { isOver, type Book } from "@/dev/store";
import { zoomNow } from "@/dev/zoom";
import { painted } from "@/lib/painted";
import { useCalm } from "@/dev/calm";
import type { Boss } from "@/scene/night";
import { SHEETS } from "@/scene/world";
import { drawPeople, paintGround, pathOf, type Hand, type Mood, type Shape } from "./draw";

/** Milliseconds somebody may wait before he comes over. */
const LONG = 20_000;
/** Milliseconds between two pictures: while something moves, and while everybody rests. A picture costs work even when nothing happens in it, and one that nobody sees is not drawn at all. */
const LIVELY = 33, CALM = 1000;
/** Without a job they stay up for as long as you are around. After this long without you they sleep. */
const UP = 45_000;
/** Now and then a buffalo comes by, and takes its time. */
const BUFFALO = 40_000, CROSSING = 11_000, PARTY = 4500;
/** And now and then a shower. */
const RAIN = 95_000, SHOWER = 14_000;
/** This many cracks of yours within this time, and they have had enough. It ends by itself. */
const PATIENCE = 5, SOON = 12_000, STRIKE = 15_000;
const SWING = 620, TALK = 2600;
const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = fail; image.src = src; });
type Visit = { to: string; crack: boolean; text: string; answer?: string };

/** The life of the field: he walks, cracks the whip and shouts, they talk back. All of it is play, and nothing here reaches the job. */
export function useField({ ground, people, book, hands, shape, words }: { ground: RefObject<HTMLCanvasElement | null>; people: RefObject<HTMLCanvasElement | null>; book: Book | null; hands: Hand[]; shape: Shape; words: DevWords }) {
  const still = useCalm();
  const [said, setSaid] = useState<{ who: string; text: string } | null>(null);
  const [strike, setStrike] = useState(false);
  const now = useRef({ book, hands, shape, words, still, strike });
  now.current = { book, hands, shape, words, still, strike };
  const moods = useRef(new Map<string, Mood>());
  const queue = useRef<Visit[]>([]);
  const cracks = useRef<number[]>([]);
  const turn = useRef(0);
  const wake = useRef(() => {});
  const pick = (all: string[]) => all[turn.current++ % all.length];

  useEffect(() => { if (!said) return; const timer = setTimeout(() => setSaid(null), TALK); return () => clearTimeout(timer); }, [said]);
  useEffect(() => { if (!strike) return; const timer = setTimeout(() => setStrike(false), STRIKE); return () => clearTimeout(timer); }, [strike]);

  /** You send him over to somebody. */
  const whip = useCallback((id: string) => {
    const { hands, words: { scene }, strike } = now.current;
    const hand = hands.find((one) => one.id === id);
    if (!hand || strike || hand.state === "stopped") return;
    const time = Date.now();
    cracks.current = [...cracks.current.filter((at) => time - at < SOON), time];
    if (cracks.current.length >= PATIENCE) { cracks.current = []; queue.current = []; setSaid(null); setStrike(true); return; }
    if (queue.current.length > 2) return;
    queue.current.push({ to: id, crack: true, text: pick(scene.slow), answer: pick(hand.state === "idle" ? scene.asleep : hand.state === "done" ? scene.finished : scene.each[id]?.hit ?? scene.grumbles) });
    wake.current();
  }, []);
  const treat = useCallback(() => setStrike(false), []);
  /** Somebody is glad about something, and says so. */
  const cheer = useCallback((id: string, text: string) => { const mood = moods.current.get(id); if (mood) mood.happy = performance.now(); wake.current(); setSaid({ who: id, text }); }, []);

  // Whatever changes on the desk is in the next picture, also when that one was far away.
  useEffect(() => wake.current());

  useEffect(() => {
    const ink = people.current?.getContext("2d"), soil = ground.current?.getContext("2d");
    if (!ink || !soil) return;
    let live = true, naps = false, frame = 0, rest: ReturnType<typeof setTimeout> | undefined, last = 0, seen = false, sized = "", sown = "", stroll = 2000, moved = performance.now(), chat = 6000, herd = { at: performance.now() + 14_000 - BUFFALO, row: 0 }, rain = performance.now() + 40_000 - RAIN, party = -1e5;
    let art: { night: typeof import("@/scene/night"); city: HTMLImageElement; dev: HTMLCanvasElement } | null = null;
    const boss: Boss = { ...pathOf(now.current.shape, 0), face: "down", step: 0 };
    let hit = { to: "", at: -1e4 }, goal: { y: number; then?: () => void } | null = null, says = { text: "", until: 0 };
    // What happened before the page was open is no news.
    const old = () => (now.current.book?.log ?? []).reduce((most, { at, seq }) => (at < Date.now() - 1500 ? Math.max(most, seq) : most), 0);
    let heard = old(), job = now.current.book?.job.id;
    const waits = new Map<string, { state: string; at: number }>();

    const listen = (time: number) => {
      const { book, hands, words: { scene } } = now.current;
      if (book?.job.id !== job) { job = book?.job.id; heard = old(); waits.clear(); queue.current = []; }
      for (const { seq, body, agent } of book?.log ?? []) {
        if (seq <= heard) continue;
        heard = seq;
        if (body.kind === "run" && body.run.state === "failed" && body.run.test && agent) queue.current.push({ to: agent, crack: true, text: pick(scene.red), answer: pick(scene.excuses) });
        if (body.kind === "review" && !body.review.passed) { const to = book!.plan?.parts.find(({ id }) => id === body.review.part)?.agent; if (to) queue.current.push({ to, crack: true, text: pick(scene.back), answer: scene.each[to] ? pick(scene.each[to].back) : body.review.round > 1 ? scene.grumbles[0] : scene.sorry }); }
        if (body.kind === "review" && body.review.passed) { const by = book!.plan?.parts.find(({ id }) => id === body.review.part)?.agent, mood = by && moods.current.get(by); if (mood) { mood.happy = time; if (scene.each[by]) setSaid({ who: by, text: pick(scene.each[by].done) }); } }
        if (body.kind === "job" && ["ready", "accepted"].includes(body.job.state)) { queue.current = []; says = { text: scene.merged, until: time + 5000 }; party = time; }
      }
      if (!book || isOver(book) || book.job.state === "ready") return;
      for (const { id, state } of hands) {
        const known = waits.get(id);
        if (known?.state !== state) { waits.set(id, { state, at: time }); continue; }
        if (!["waiting", "asking"].includes(state) || time - known.at < LONG || queue.current.length || goal) continue;
        known.at = time;
        // When they wait for you it is not them he turns to.
        queue.current.push({ to: id, crack: false, text: pick(state === "asking" || book.job.state === "approval" ? scene.you : scene.slow) });
        break;
      }
    };

    const draw = (time: number) => {
      const { book, hands, shape, still, strike, words: { scene, crew: say } } = now.current;
      const free = !book || isOver(book) || book.job.state === "ready";
      const resting = free && time - moved > UP;
      const calm = !seen || !art || document.hidden || still || (resting && !goal && !queue.current.length && !says.text && !strike && time - hit.at > SWING);
      naps = calm;
      if (!calm) frame = requestAnimationFrame(draw); else if (seen && art && !document.hidden) rest = setTimeout(() => { frame = requestAnimationFrame(draw); }, CALM);
      if (!calm && time - last < LIVELY - 4) return;
      const delta = Math.min(100, time - (last || time));
      last = time;
      if (!seen || !art || document.hidden || !shape.width) return;
      const dpr = Math.min(4, (devicePixelRatio || 1) * zoomNow()), size = `${shape.width} ${shape.height} ${dpr}`;
      if (size !== sized) {
        sized = size; sown = "";
        for (const one of [ink, soil]) { [one.canvas.width, one.canvas.height] = [Math.round(shape.width * dpr), Math.round(shape.height * dpr)]; one.setTransform(dpr, 0, 0, dpr, 0, 0); one.imageSmoothingEnabled = false; }
      }
      const seeds = `${shape.row} ${hands.map(({ ripe, red, state }) => `${ripe}${red}${["asking", "failed", "stopped"].includes(state) ? state : ""}`).join()} ${shape.scale}`;
      // Whoever was not here a moment ago comes down from the sky. At the start everybody is here already.
      for (const { id } of hands) if (!moods.current.has(id)) { const first = moods.current.size === 0 || !sown; moods.current.set(id, { born: first ? -1e5 : time, happy: -1e5, scared: -1e5 }); if (!first) setSaid({ who: id, text: pick(say.hired) }); }
      for (const id of moods.current.keys()) if (!hands.some((hand) => hand.id === id)) moods.current.delete(id);
      if (seeds !== sown) { sown = seeds; paintGround(soil, shape, hands); }
      listen(time);
      const swing = Math.min(1, (time - hit.at) / SWING);
      if (time > says.until) says.text = "";
      const next = swing >= 1 && !goal && !strike ? queue.current.shift() : undefined;
      const n = next ? hands.findIndex(({ id }) => id === next.to) : -1;
      if (next && n >= 0) goal = { y: pathOf(shape, n).y, then: () => {
        boss.face = "left";
        if (next.crack) { hit = { to: next.to, at: time }; if (settings().sound) art!.night.playCrack(); const mood = moods.current.get(next.to); if (mood) mood.scared = time + 450; }
        says = { text: next.text, until: time + TALK };
        if (next.answer) setSaid({ who: next.to, text: next.answer });
      } };
      if (goal && swing >= 1) {
        const far = goal.y - boss.y, step = still ? Infinity : (goal.then ? 0.0085 : 0.0018) * delta;
        if (Math.abs(far) <= step) { boss.y = goal.y; boss.step = 0; const { then } = goal; goal = null; then?.(); }
        else { boss.face = far > 0 ? "down" : "up"; boss.y += Math.sign(far) * step; boss.step += delta * (goal.then ? 0.014 : 0.006); }
      } else if (!goal && !resting && !still && !strike && hands.length && (stroll -= delta) < 0) { stroll = 2500 + (turn.current % 3) * 900; goal = { y: pathOf(shape, Math.floor(Math.random() * hands.length)).y }; }
      if (resting && !goal && swing >= 1) boss.face = "down";
      if (free && !resting && !still && !strike && (chat -= delta) < 0 && hands.length) { chat = 9000 + (turn.current % 4) * 2500; setSaid({ who: hands[Math.floor(Math.random() * hands.length)].id, text: pick(say.bored) }); }
      if (!resting && !still && !strike && time - herd.at > BUFFALO) { herd = { at: time, row: Math.floor(Math.random() * hands.length) }; setTimeout(() => { const near = now.current.hands[herd.row]; if (live && near) setSaid({ who: near.id, text: now.current.words.crew.buffalo }); }, CROSSING * 0.4); }
      if (!resting && !still && time - rain > RAIN) rain = time;
      const far = (time - herd.at) / CROSSING, wet = resting || still ? 0 : Math.max(0, Math.min(1, (time - rain) / 1500, (rain + SHOWER - time) / 1500));
      // A window that got smaller does not leave him standing outside.
      boss.y = Math.min(boss.y, pathOf(shape, Math.max(0, hands.length - 1)).y);
      const struck = swing < 1 ? hands.findIndex(({ id }) => id === hit.to) : -1;
      drawPeople(ink, art.city, art.dev, { shape, hands, moods: moods.current, boss, buffalo: far < 1 && !resting && !still ? { far, row: Math.min(herd.row, hands.length - 1) } : null, party: time - party < PARTY, wet, swing: still && swing < 1 ? 0.6 : swing, struck, says: says.text, asleep: resting && !goal && swing >= 1, strike, time, still, bang: scene.bang });
    };

    wake.current = () => { if (!live || !naps) return; naps = false; clearTimeout(rest); cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
    const up = () => wake.current();
    const around = () => { const slept = performance.now() - moved > UP; moved = performance.now(); if (slept) up(); };
    document.addEventListener("visibilitychange", up);
    window.addEventListener("pointermove", around, { passive: true });
    window.addEventListener("keydown", around);
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; up(); });
    watch.observe(ink.canvas);
    void painted().then(() => Promise.all([import("@/scene/night"), load(SHEETS.city)])).then(([night, city]) => { if (live) { art = { night, city, dev: night.dressDev(city) }; up(); } }, () => { /* No pictures, and the words work all the same. */ });
    frame = requestAnimationFrame(draw);
    return () => { live = false; clearTimeout(rest); cancelAnimationFrame(frame); watch.disconnect(); document.removeEventListener("visibilitychange", up); window.removeEventListener("pointermove", around); window.removeEventListener("keydown", around); };
  }, []);

  return { said, strike, whip, treat, cheer };
}
