import { useEffect, useRef, type RefObject } from "react";
import { cn } from "@/lib/cn";
import { painted } from "@/lib/painted";
import { STAFF, person, type Role } from "@/team/staff";
import type { Director } from "@/team/director";
import { EDGE, H, SHEETS, T, W, deskList, pen, type Sheets } from "@/scene/world";

/** Which way somebody looks, as a column on the sheet. */
const COLUMN = { left: 0, down: 1, up: 2, right: 3 };
/** Every room is drawn by code of its own. It comes along with the pictures, when the room is shown. */
const fetchOffice = () => import("@/scene/office");
const fetchFarm = () => import("@/scene/farm");
const fetchNight = () => import("@/scene/night");

const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => {
  const image = new Image();
  image.onload = () => done(image);
  image.onerror = fail;
  image.src = src;
});

/** The room, seen from above. The canvas draws; the speech is ordinary text on top. */
export function Office({ director, follow, label, className, onPick }: { director: Director; follow: RefObject<Role | null>; label: string; className?: string; onPick: (id: Role) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shout = useRef<HTMLParagraphElement>(null);
  const you = useRef<HTMLElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const tags = useRef<Partial<Record<Role, HTMLDivElement | null>>>({});

  /** The floor is painted once, with a desk for everybody. */
  const desks = STAFF.length;

  useEffect(() => {
    const host = box.current;
    const ink = canvas.current?.getContext("2d");
    if (!host || !canvas.current || !ink) return;
    const scene = director.look.id;
    let office: Awaited<ReturnType<typeof fetchOffice>> | null = null;
    let farm: Awaited<ReturnType<typeof fetchFarm>> | null = null;
    let night: Awaited<ReturnType<typeof fetchNight>> | null = null;
    /** The night is shown close up, also before it is there. */
    const close = scene === "night";
    let frame = 0;
    let last = 0;
    let live = true;
    let seen = false;
    let sheets: Sheets | null = null;
    let floor: HTMLCanvasElement | null = null;
    let dev: HTMLCanvasElement | null = null;
    let scale = 3;
    let camera = NaN;
    let watching: Role = "lead";
    let drag: { x: number; camera: number } | null = null;

    /** Tiles that must be in view: the desks across and the people up and down. The wall round them may be cut. */
    const [across, tall] = [16, 7.2];
    const offset = () => (host.clientHeight - H * T * scale) / (scene === "farm" ? 4 : 2);
    // How many real pixels one of ours takes, on this screen and in a frame that has grown.
    const density = () => Math.min(3, (window.devicePixelRatio || 1) * ((host as { currentCSSZoom?: number }).currentCSSZoom ?? 1));
    let dpr = 0;
    const size = () => {
      // The page may be gone by the time this is told of a new size.
      if (!canvas.current) return;
      dpr = density();
      // Whole pixels only, or the drawing goes soft.
      // The field is shown close up and the camera runs after the developer.
      const fits = (close ? host.clientHeight / (tall * T) : Math.min(host.clientWidth / (across * T), host.clientHeight / (tall * T))) + 0.01;
      // A small room goes in quarter steps, so that everyone is in view, and never grows past two.
      scale = host.clientWidth < 640 ? Math.min(2, Math.max(1.25, Math.floor(fits * 4) / 4)) : Math.max(2, Math.floor(fits));
      canvas.current.width = Math.round(host.clientWidth * dpr);
      canvas.current.height = Math.round(host.clientHeight * dpr);
      ink.setTransform(dpr, 0, 0, dpr, 0, 0);
      ink.imageSmoothingEnabled = false;
    };

    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      const delta = Math.min(0.1, (time - (last || time)) / 1000);
      last = time;
      // The timesheet further down needs the day to go on while the floor is out of view.
      director.tick(delta);
      if (!sheets || !floor || !seen) return;
      if (dpr !== density()) size();

      // The whip runs on real time, so it also cracks while everyone is on strike.
      const swing = director.still ? 1 : Math.min(1, (performance.now() - director.crack.at) / 620);
      const hit = close && swing > 0.42 && swing < 0.62;
      const view = host.clientWidth / (T * scale);
      const whole = view >= across;
      // Where the floor does not fit, look at whoever has something going on.
      const active = (id: Role) => { const who = director.actors.find((one) => one.id === id); return Boolean(who) && !who!.hidden && Boolean(who!.busy || who!.say || who!.paper); };
      if (active("lead") || director.view.phase !== "working") watching = "lead";
      else if (!active(watching)) watching = STAFF.find(({ id }) => active(id))?.id ?? watching;
      // Whoever was followed or looked at may have left.
      const here = (id: Role | null) => (id && director.actors.some((who) => who.id === id) ? id : null);
      const eye = here(follow.current) ?? here(watching) ?? "lead";
      const actor = director.actor(eye);
      const goal = (night && !follow.current ? director.boss.x : actor.x) + 0.5 - view / 2;
      const want = whole ? (W - view) / 2 : drag ? drag.camera : Math.max(0, Math.min(W - view, goal));
      camera = Number.isNaN(camera) || whole || director.still ? want : camera + (want - camera) * (1 - Math.exp(-delta * (night ? 2.6 : 5)));
      const offX = Math.round(-camera * T * scale) + (hit ? (Math.floor(time / 30) % 2 ? 4 : -4) : 0);
      const offY = Math.round(offset());

      ink.clearRect(0, 0, host.clientWidth, host.clientHeight);
      ink.save();
      ink.translate(offX, offY);
      ink.scale(scale, scale);
      ink.drawImage(floor, -EDGE * T, -EDGE * T);
      const put = pen(ink, sheets);
      if (office) office.drawFan(ink, time, director.still);
      if (farm) farm.drawFarm(ink, time, director.still);
      if (night) night.lightNight(ink, director.actors.filter((who) => who.busy && !who.hidden), director.boss, time);

      const things: { y: number; draw: () => void }[] = [];
      for (const [role, [x, y]] of scene === "office" ? deskList() : []) {
        const who = director.actor(role);
        const on = !who.hidden && Math.abs(who.x - x - 0.5) < 0.1 && Math.abs(who.y - y - 1) < 0.1;
        things.push({ y: y + 0.3, draw: () => {
          put("rooms", on || !director.hired.has(role) ? 21 : 22, 4, x + 0.5, y - 0.45);
          if (who.busy && on) { ink.fillStyle = Math.floor(time / 130) % 3 ? "#8ff0ff" : "#ffffff"; ink.fillRect((x + 0.5) * T + 5 + (Math.floor(time / 90) % 5), (y - 0.45) * T + 5, 2, 1); }
        } });
      }
      if (dev) things.push({ y: director.boss.y + 0.1, draw: () => night!.drawDev(ink, dev!, director.boss, swing) });
      for (const who of director.actors) {
        if (who.hidden) continue;
        things.push({ y: who.y + 0.02, draw: () => {
          const foot = who.step ? 1 + (Math.floor(who.step) % 2) : 0;
          const jump = night && director.crack.to === who.id && swing > 0.42 && swing < 0.95 ? Math.sin(((swing - 0.42) / 0.53) * Math.PI) * 0.55 : 0;
          const lift = jump + (who.busy ? Math.floor(time / 180) % 2 / T : 0);
          put("city", 23 + COLUMN[who.face], person(who.id).row + foot, who.x, who.y - 0.35 - lift);
          if (farm) farm.drawHat(ink, who.id === "lead", who.x, who.y - 0.42 - lift);
          if (night) night.drawHead(ink, person(who.id).ink, who.face, who.x, who.y - 0.42 - lift, Math.floor(time / 170 + who.x * 3) % 19 === 0);
          if (who.paper) {
            const px = Math.round((who.x + (who.face === "left" ? -0.12 : 0.62)) * T);
            const py = Math.round((who.y + 0.2) * T);
            ink.fillStyle = "#3f4257"; ink.fillRect(px - 1, py - 1, 9, 10);
            ink.fillStyle = "#ffffff"; ink.fillRect(px, py, 7, 8);
            ink.fillStyle = "#8d90a8"; ink.fillRect(px + 1, py + 2, 5, 1); ink.fillRect(px + 1, py + 4, 4, 1);
          }
        } });
      }
      things.sort((a, b) => a.y - b.y).forEach((thing) => thing.draw());
      if (night && director.crack.to) night.drawWhip(ink, director.boss, director.actor(director.crack.to), swing);

      // A message crosses the floor in the colour of whoever sent it.
      for (const link of director.links) {
        const age = (director.now - link.at) / 1.3;
        const [from, to] = [director.actor(link.from), director.actor(link.to)];
        if (age > 1 || !from || !to || from.hidden || to.hidden) continue;
        const [x1, y1, x2, y2] = [from.x + 0.5, from.y, to.x + 0.5, to.y].map((n) => n * T);
        const dots = Math.max(2, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 5));
        const head = Math.min(1, age * 1.6);
        ink.fillStyle = "#26283a";
        for (let i = 0; i <= dots; i++) if (i / dots <= head) ink.fillRect(Math.round(x1 + ((x2 - x1) * i) / dots) - 1, Math.round(y1 + ((y2 - y1) * i) / dots) - 1, 4, 4);
        ink.fillStyle = person(link.from).ink;
        for (let i = 0; i <= dots; i++) if (i / dots <= head) ink.fillRect(Math.round(x1 + ((x2 - x1) * i) / dots), Math.round(y1 + ((y2 - y1) * i) / dots), 2, 2);
        const [hx, hy] = [Math.round(x1 + (x2 - x1) * head), Math.round(y1 + (y2 - y1) * head)];
        ink.fillStyle = "#26283a"; ink.fillRect(hx - 5, hy - 4, 11, 9);
        ink.fillStyle = person(link.from).ink; ink.fillRect(hx - 4, hy - 3, 9, 7);
        ink.fillStyle = "#26283a"; ink.fillRect(hx - 2, hy - 1, 5, 1); ink.fillRect(hx - 2, hy + 1, 3, 1);
      }

      ink.restore();
      if (night) {
        const [x, y] = [offX + (director.boss.x + 0.5) * T * scale, offY + (director.boss.y - 0.45) * T * scale];
        const bubble = shout.current;
        if (bubble) {
          if (bubble.textContent !== director.bossSays) bubble.textContent = director.bossSays;
          // The crack gets the stage to itself.
          bubble.hidden = !director.bossSays || swing < 1;
          you.current!.style.transform = `translate(${Math.round(x)}px, ${Math.round(offY + (director.boss.y + 0.7) * T * scale)}px) translateX(-50%)`;
          const half = bubble.offsetWidth / 2;
          bubble.style.transform = `translate(${Math.round(Math.min(host.clientWidth - half - 6, Math.max(half + 6, x)))}px, ${Math.round(y)}px) translate(-50%, -100%)`;
        }
      }
      if (night && director.crack.to) {
        const who = director.actor(director.crack.to);
        night.drawBang(ink, "CHÁT!", Math.min(host.clientWidth - 70, Math.max(70, offX + (who.x + 0.5) * T * scale)), Math.max(50, offY + (who.y - 0.5) * T * scale), swing);
      }

      // Where each name ended up, so two people standing close do not print one over the other.
      const named: { x: number; y: number; half: number }[] = [];
      for (const who of director.actors) {
        const tag = tags.current[who.id];
        if (!tag) continue;
        const [bubble, bar, name, badge] = tag.children as unknown as HTMLElement[];
        // Nobody talks over the crack.
        const struck = night && swing < 1 && director.crack.to ? director.actor(director.crack.to) : null;
        const hush = struck && Math.hypot(who.x - struck.x, who.y - struck.y) < 3;
        const text = hush ? "" : who.say;
        tag.style.visibility = who.hidden ? "hidden" : "visible";
        if (who.hidden) continue;
        if (bubble.textContent !== text) bubble.textContent = text;
        bubble.hidden = !text;
        bar.hidden = !who.busy || !!text;
        (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${who.done})`;
        const x = offX + (who.x + 0.5) * T * scale;
        const half = bubble.hidden ? 24 : bubble.offsetWidth / 2;
        // Bubbles stay inside the window; whoever is off screen says nothing.
        const inside = Math.min(host.clientWidth - half - 6, Math.max(half + 6, x));
        if (x < -30 || x > host.clientWidth + 30) tag.style.visibility = "hidden";
        // Nor does the top of the window cut them off: they come down over the speaker's head instead.
        bubble.style.marginBottom = bubble.hidden ? "" : `${Math.min(9, Math.round(offY + (who.y - 0.42) * T * scale) - bubble.offsetHeight - 4)}px`;
        tag.style.transform = `translate(${Math.round(inside)}px, ${Math.round(offY + (who.y - 0.42) * T * scale)}px)`;
        badge.hidden = !!hush || !who.mood || !!text || !!who.busy;
        badge.textContent = who.mood === "fixing" ? "!" : director.still ? "..." : ".".repeat(1 + (Math.floor(time / 400) % 3));
        badge.style.background = who.mood === "fixing" ? "#ff8d85" : "#ffdc5e";
        const wide = name.offsetWidth / 2;
        const top = offY + (who.y - 0.42) * T * scale + T * scale * 1.12;
        let drop = 0;
        while (named.some((other) => Math.abs(other.x - x) < other.half + wide + 1 && Math.abs(other.y - top - drop) < 16)) drop += 17;
        named.push({ x, y: top + drop, half: wide });
        name.style.transform = `translate(${Math.round(x - inside)}px, ${Math.round(T * scale * 1.12 + drop)}px) translateX(-50%)`;
        tag.style.zIndex = text ? "2" : "1";
      }
    };

    const down = (event: PointerEvent) => { drag = { x: event.clientX, camera }; };
    const move = (event: PointerEvent) => {
      if (!drag || host.clientWidth / (T * scale) >= across) return;
      drag.camera = Math.max(0, Math.min(W - host.clientWidth / (T * scale), drag.camera - (event.clientX - drag.x) / (T * scale)));
      drag.x = event.clientX;
      camera = drag.camera;
    };
    const up = () => { drag = null; };
    // In the field a click sends the developer over. Elsewhere it opens what that person knows.
    let pressed = 0;
    const press = (event: PointerEvent) => { pressed = event.clientX; };
    const click = (event: MouseEvent) => {
      if (Math.abs(event.clientX - pressed) > 8) return;
      const box = host.getBoundingClientRect();
      const zoom = box.width / host.clientWidth || 1;
      const x = (event.clientX - box.left) / zoom / (T * scale) + camera - 0.5;
      const y = ((event.clientY - box.top) / zoom - offset()) / (T * scale) - 0.2;
      const [near] = director.actors.filter((who) => !who.hidden).map((who) => ({ id: who.id, far: Math.hypot(who.x - x, who.y - y) })).sort((a, b) => a.far - b.far);
      if (!near || near.far > 1.1) return;
      if (close) director.hurry(near.id); else pick.current(near.id);
    };
    host.addEventListener("pointerdown", press);
    host.addEventListener("click", click);
    host.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    const resize = new ResizeObserver(size);
    resize.observe(host);
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
    watch.observe(host);
    void painted().then(() => Promise.all([load(SHEETS.city), load(SHEETS.rooms), scene === "office" ? fetchOffice() : null, scene === "farm" ? fetchFarm() : null, close ? fetchNight() : null])).then(([city, rooms, inside, yard, dark]) => {
      if (!live) return;
      [office, farm, night] = [inside, yard, dark];
      sheets = { city, rooms };
      dev = night?.dressDev(city) ?? null;
      floor = (farm?.paintFarm ?? night?.paintNight ?? office?.paintOffice)?.() ?? null;
    }, () => { /* No connection. The people are on the page as names, and the work goes on. */ });
    frame = requestAnimationFrame(draw);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      watch.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointerdown", press);
      host.removeEventListener("click", click);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [director, follow, director.look.id, desks]);

  return (
    <div ref={box} className={cn("office", "relative touch-pan-y overflow-hidden select-none", director.look.id === "night" ? "cursor-crosshair" : "cursor-pointer", className)}>
      <canvas ref={canvas} role="img" aria-label={label} className="absolute inset-0 size-full" />
      <div aria-hidden className="office-tags pointer-events-none absolute inset-0">
        {director.look.id === "night" ? <><b ref={you} className="absolute top-0 left-0 bg-[#ffe26b] px-1 text-[13px] leading-[1.25] font-semibold text-[#1c1e2c]">Dev</b><p ref={shout} hidden className="f6-say f6-shout absolute top-0 left-0 z-[3] w-max max-w-[13rem]" /></> : null}
        {STAFF.map(({ id }) => (
          <div key={id} ref={(node) => { tags.current[id] = node; }} className="office-tag absolute top-0 left-0" style={{ visibility: "hidden" }}>
            <p className="f6-say absolute bottom-0 w-max max-w-[13rem] -translate-x-1/2" />
            <span className="absolute bottom-0 h-[9px] w-12 -translate-x-1/2 border-[3px] border-[#33364a] bg-white"><i className="block h-full w-full origin-left bg-[#e8803a]" /></span>
            <b className="absolute top-0 left-0 bg-[var(--t0)] px-1 whitespace-nowrap text-[13px] leading-[1.25] font-semibold" style={{ color: person(id).ink }}>{person(id).name}</b>
            <span className="absolute bottom-1.5 h-6 w-8 -translate-x-1/2 border-[3px] border-[#33364a] text-center text-base leading-[18px] font-bold text-[#26283a]" />
          </div>
        ))}
      </div>
    </div>
  );
}
