import { useCallback, useEffect, useRef, useState } from "react";
import { isAway, onBack } from "@/dev/around";
import { useDesk } from "@/dev/desk";
import { faceOf, inkOf } from "@/dev/faces";
import { outfitOf } from "@/dev/clothes";
import { settings, useSettings } from "@/dev/settings";
import type { Agent } from "@/dev/wire";
import { painted } from "@/lib/painted";
import { useCalm } from "@/dev/calm";
import { SHEETS } from "@/scene/world";
import { HIGH, drawStrip } from "./draw";

const SWING = 620, TALK = 2600;
/** Milliseconds between two pictures: while the whip flies, and while somebody only hoes. */
const LIVELY = 33, CALM = 190;
/** By himself he does it without a sound, and they only talk about it every third time. */
const CHATTY = 3;
/** Milliseconds until he does it again by himself. */
const often = () => (settings().whip || Infinity) * 1000;
const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = fail; image.src = src; });

/** Two people on the edge of the box you write in: `who` works at one end, you stand at the other with the whip. It cracks every few seconds, and when you press it or send something (`sent` counts that). Who wants a plain box has them go. */
export function DevWhip(all: Strip) { const { fun, people } = useSettings(); return fun && people ? <Two {...all} /> : null; }

type Strip = { who: Pick<Agent, "id" | "role" | "name">; sent?: number };
function Two({ who, sent = 0 }: Strip) {
  const { words: { scene } } = useDesk();
  const still = useCalm();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [said, setSaid] = useState("");
  const swung = useRef({ at: -1e5, count: 0, talks: false });
  const wake = useRef(() => {}), again = useRef(() => {});
  const now = useRef({ who, scene, still });
  now.current = { who, scene, still };

  const crack = useCallback((yours: boolean) => {
    const time = performance.now();
    if (time - swung.current.at < SWING) { swung.current.talks ||= yours; return; }
    const count = swung.current.count + 1;
    swung.current = { at: time, count, talks: yours || count % CHATTY === 0 };
    const { grumbles } = now.current.scene;
    // Nobody wants that read out every few seconds.
    if (yours) setSaid(grumbles[(count - 1) % grumbles.length]);
    if (yours && settings().sound) void import("@/scene/night").then(({ playCrack }) => playCrack());
    wake.current();
  }, []);
  const known = useRef(sent);
  useEffect(() => { if (sent !== known.current) { known.current = sent; crack(true); } }, [sent, crack]);

  useEffect(() => {
    const host = canvas.current!, ink = host.getContext("2d");
    if (!ink) return;
    let live = true, seen = false, timer: ReturnType<typeof setTimeout> | undefined;
    let next = performance.now() + often();
    let art: { city: HTMLImageElement; dev: HTMLCanvasElement } | null = null;
    const draw = () => {
      clearTimeout(timer);
      if (!live || !art || !seen || document.hidden || !host.clientWidth) return;
      const time = performance.now(), { who, scene, still } = now.current;
      if (time - swung.current.at < SWING) next = swung.current.at + often();
      // Without you looking there is nobody to hurry them, and nothing to catch up on.
      const away = isAway();
      if (!still && !away && time > next) { next = time + often(); crack(false); return; }
      const { at, count, talks: chatty } = swung.current, since = time - at;
      const width = host.clientWidth, dpr = Math.min(4, host.getBoundingClientRect().width / width * (devicePixelRatio || 1)), [w, h] = [Math.round(width * dpr), Math.round(HIGH * dpr)];
      if (host.width !== w || host.height !== h) { host.width = w; host.height = h; }
      ink.setTransform(dpr, 0, 0, dpr, 0, 0);
      ink.imageSmoothingEnabled = false;
      const swing = Math.min(1, since / SWING), talks = chatty && since < SWING + TALK;
      drawStrip(ink, art.city, art.dev, { width, face: faceOf(who), ink: inkOf(who), outfit: outfitOf(settings(), who.id), swing: still && swing < 1 ? 0.6 : swing, time, still, shout: talks ? scene.slow[count % scene.slow.length] : "", answer: talks ? scene.grumbles[(count - 1) % scene.grumbles.length] : "", bang: scene.bang });
      if (talks || swing < 1 || (!still && !away)) timer = setTimeout(draw, swing < 1 && !still ? LIVELY : CALM);
    };
    wake.current = draw;
    const deaf = onBack(() => { next = performance.now() + often(); draw(); });
    again.current = () => { next = performance.now() + often(); draw(); };
    document.addEventListener("visibilitychange", draw);
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; draw(); });
    const size = new ResizeObserver(draw);
    watch.observe(host); size.observe(host);
    void painted().then(() => Promise.all([import("@/scene/night"), load(SHEETS.city)])).then(([night, city]) => { art = { city, dev: night.dressDev(city) }; draw(); }, () => { /* Without pictures there is no strip, and the box works all the same. */ });
    return () => { live = false; deaf(); clearTimeout(timer); watch.disconnect(); size.disconnect(); document.removeEventListener("visibilitychange", draw); };
  }, [crack]);
  const { whip, clothes } = useSettings();
  // Somebody else at the other end, or in other clothes.
  useEffect(() => { wake.current(); }, [who.id, who.name, clothes]);
  useEffect(() => { again.current(); }, [whip]);

  return (
    <button type="button" onClick={() => crack(true)} title={`${scene.whip}. ${scene.play}`} aria-label={`${scene.whip}: ${who.name}`} className="dev-whip block w-full cursor-crosshair" style={{ height: HIGH }}>
      <canvas ref={canvas} aria-hidden className="block w-full" style={{ height: HIGH }} />
      <span role="status" className="sr-only">{said}</span>
    </button>
  );
}
