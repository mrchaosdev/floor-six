import { useEffect, useRef, useState, type RefObject } from "react";
import type { Director, View } from "@/team/director";
import type { Server } from "@/team/live";

/** How long nobody may do anything before the example starts by itself. */
const QUIET = 8000;

/**
 * Left alone and in sight, the scripted demo types its first job itself. Live agents cost money, so they wait for you.
 * It also makes way for a plan from a link. Anything you press or type ends it for good.
 */
export function useDemo(director: Director, view: View, server: Server | null | undefined, held: boolean, box: RefObject<HTMLElement | null>) {
  const [typed, setTyped] = useState("");
  const [typing, setTyping] = useState(false);
  const touched = useRef(false);
  const known = useRef(server);
  known.current = server;
  const waiting = useRef(held);
  waiting.current = held;
  const { look } = view;

  useEffect(() => {
    const section = box.current;
    if (!section) return;
    const { ask } = look.jobs[0];
    let n = 0;
    let quiet = performance.now();
    let seen = false;
    let timer: ReturnType<typeof setTimeout>;
    const watch = new IntersectionObserver(([entry]) => { seen = entry.intersectionRatio > 0.4; }, { threshold: [0, 0.4, 0.6] });
    watch.observe(section);
    const stir = () => { quiet = performance.now(); };
    const moves = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const name of moves) section.addEventListener(name, stir, { passive: true });
    window.addEventListener("scroll", stir, { passive: true });
    const stop = () => { if (n) { n = 0; setTyping(false); if (!touched.current) setTyped(""); } };
    const step = () => {
      if (touched.current || director.view.live || director.view.phase !== "idle") { stop(); if (touched.current) return; timer = setTimeout(step, 400); stir(); return; }
      const ready = seen && !document.hidden && known.current !== undefined && !waiting.current;
      if (!ready) stir();
      if (!ready || performance.now() - quiet < QUIET) { stop(); timer = setTimeout(step, 400); return; }
      n = director.still ? ask.length : n + 1;
      setTyping(true);
      setTyped(ask.slice(0, n));
      if (n < ask.length) timer = setTimeout(step, 45);
      else timer = setTimeout(() => {
        stop();
        if (touched.current || director.view.live || director.view.phase !== "idle" || waiting.current) return;
        director.auto = true;
        void director.listen(ask);
      }, 700);
    };
    timer = setTimeout(step, 400);
    return () => {
      clearTimeout(timer);
      watch.disconnect();
      for (const name of moves) section.removeEventListener(name, stir);
      window.removeEventListener("scroll", stir);
      setTyping(false);
      if (!touched.current) setTyped("");
    };
  }, [director, look, box]);

  /** You are here: the example makes way and stays away. */
  const touch = () => {
    director.auto = false;
    if (touched.current) return;
    touched.current = true;
    setTyping(false);
    if (director.view.phase === "idle") setTyped("");
  };
  const type = (text: string) => { touch(); setTyped(text); };
  return { typed, type, touch, playing: typing || (director.auto && view.phase !== "idle") };
}
