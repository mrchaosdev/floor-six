import { chance, corn, drawBang, drawDev, drawHead, drawWhip, type Boss } from "@/scene/night";
import { T } from "@/scene/world";
import { drawBody, drawHat } from "@/scene/dressed";
import type { Outfit } from "@/dev/clothes";
import { person, type Role } from "@/team/staff";
import type { Agent } from "@/dev/wire";

/** Somebody in the field, and how it goes. `away` is who was stopped. */
export type Hand = { id: string; face: Role; name: string; state: Agent["state"] | "asleep"; outfit: Outfit };
export type Shape = { scale: number; wide: number; high: number; spots: { x: number; y: number }[] };
const SKY = 1.35;

/** Everybody and their names fit, however small the corner is: as large as it goes, in half steps so that the drawing stays sharp. */
export function shapeOf(width: number, height: number, count: number): Shape {
  const columns = Math.max(3, Math.ceil(count / 2)), rows = count > 3 ? 2 : 1;
  const scale = [4, 3.5, 3, 2.5, 2, 1.5].find((one) => width / (T * one) >= columns * 2.45 && height / (T * one) >= (rows > 1 ? 6.2 : 4)) ?? 1.25;
  const [wide, high] = [width / (T * scale), height / (T * scale)];
  const first = Math.max(SKY + 1.2, SKY + (high - SKY) * 0.2), last = high - 1.75;
  const spots = Array.from({ length: count }, (_, n) => {
    const row = Math.floor(n / columns), inRow = row === rows - 1 ? count - columns * (rows - 1) : columns;
    return { x: (wide * ((n % columns) + 0.5)) / inRow - 0.5, y: rows > 1 ? (row ? last : first) : (first + last) / 2 };
  });
  return { scale, wide, high, spots };
}

/** The ground, the sky and a row of corn for each of them. Painted once for each size. */
export function paintField({ wide, high, spots }: Shape) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.ceil(wide * T), Math.ceil(high * T)];
  const ink = canvas.getContext("2d")!;
  const fill = (color: string, x: number, y: number, w: number, h: number) => { ink.fillStyle = color; ink.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  fill("#2c2130", 0, 0, canvas.width, canvas.height);
  for (let y = 0; y < high * 4; y++) for (let x = 0; x < canvas.width / 8; x++) { const n = chance(x, y); if (y % 2) fill(n > 0.5 ? "#34263a" : "#302338", x * 8, y * 4, 8, 3); if (n > 0.93) fill("#443144", x * 8 + 2, y * 4 + 1, 2, 1); }
  fill("#10163a", 0, 0, canvas.width, SKY * T);
  for (let i = 0; i < 60; i++) fill(chance(i, 3) > 0.7 ? "#ffffff" : "#8b96d6", chance(i, 1) * canvas.width, chance(i, 2) * SKY * 0.7 * T, 1, 1);
  const moon = canvas.width - 22;
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (x * x + y * y < 28 && (x - 3) ** 2 + (y + 2) ** 2 > 19) fill("#fff3c4", moon + x, 8 + y, 1, 1);
  for (let x = 0; x < canvas.width / 5; x++) corn(ink, x * 5 + Math.floor(chance(x, 9) * 3), Math.round((SKY + 0.1) * T), 6 + Math.floor(chance(x, 5) * 6), true);
  // On a wide field the rows go on between them.
  if (wide > 30) for (const y of new Set(spots.map((one) => one.y))) for (let x = 0; x < wide; x += 0.4) if (spots.every((one) => one.y !== y || Math.abs(one.x + 0.4 - x) > 2)) corn(ink, x * T, (y + 0.1) * T + (Math.round(x / 0.4) % 2), 11 + Math.floor(chance(Math.round(x * 9), y) * 5), true);
  for (const { x, y } of spots) for (let i = 0; i < 6; i++) corn(ink, (x - 0.45) * T + i * 5.4, (y + 0.1) * T + (i % 2), 13 + (i % 3) * 2, false);
  return canvas;
}

type Scene = { shape: Shape; hands: Hand[]; boss: Boss; swing: number; struck: number; says: string; asleep: boolean; time: number; still: boolean };

/** One picture. Names and what he shouts stay inside the corner. */
export function drawField(ink: CanvasRenderingContext2D, city: CanvasImageSource, dev: HTMLCanvasElement, ground: HTMLCanvasElement, { shape, hands, boss, swing, struck, says, asleep, time, still }: Scene) {
  const { scale, wide, high, spots } = shape;
  const [width, height] = [wide * T * scale, high * T * scale];
  ink.save();
  ink.scale(scale, scale);
  ink.drawImage(ground, 0, 0);
  ink.globalCompositeOperation = "lighter";
  const pool = (x: number, y: number, size: number, color: string) => { const glow = ink.createRadialGradient(x * T, y * T, 0, x * T, y * T, size * T); glow.addColorStop(0, color); glow.addColorStop(1, "transparent"); ink.fillStyle = glow; ink.fillRect((x - size) * T, (y - size) * T, size * 2 * T, size * 2 * T); };
  pool(boss.x + 0.5, boss.y + 0.4, 2.2, "rgba(255,190,90,.30)");
  hands.forEach(({ state }, n) => { if (state === "working" || state === "thinking") pool(spots[n].x + 0.5, spots[n].y, 1.7, "rgba(120,225,255,.26)"); if (state === "asking") pool(spots[n].x + 0.5, spots[n].y, 1.7, "rgba(255,210,80,.34)"); });
  ink.globalCompositeOperation = "source-over";
  const things = hands.map((hand, n) => ({ y: spots[n].y, draw: () => {
    const { x, y } = spots[n];
    const busy = hand.state === "working" && !still;
    const jump = struck === n && swing > 0.42 && swing < 0.95 ? Math.sin(((swing - 0.42) / 0.53) * Math.PI) * 0.5 : hand.state === "asking" && !still ? Math.abs(Math.sin(time / 260)) * 0.16 : 0;
    const lift = jump + (busy ? Math.floor(time / 180) % 2 / T : 0);
    const face = busy ? "up" : "down";
    ink.globalAlpha = hand.state === "stopped" ? 0.4 : 1;
    drawBody(ink, city, hand.face, hand.outfit, face, 0, x * T, (y - 0.35 - lift) * T);
    const shut = ["asleep", "paused", "stopped"].includes(hand.state) || (!still && Math.floor(time / 170 + x * 3) % 19 === 0);
    drawHead(ink, person(hand.face).ink, face, x, y - 0.42 - lift, shut);
    drawHat(ink, hand.outfit.hat, x * T, (y - 0.42 - lift) * T);
    ink.globalAlpha = 1;
  } }));
  things.push({ y: boss.y + 0.05, draw: () => drawDev(ink, dev, boss, swing) });
  things.sort((a, b) => a.y - b.y).forEach(({ draw }) => draw());
  if (struck >= 0 && spots[struck]) drawWhip(ink, boss, spots[struck], swing);
  ink.restore();

  // What is written stays the same size whatever the scale is.
  const tag = (text: string, x: number, y: number, back: string, color: string, size = 11) => {
    ink.font = `600 ${size}px "Bai Jamjuree",sans-serif`;
    const half = ink.measureText(text).width / 2 + 4;
    const [cx, cy] = [Math.max(half + 2, Math.min(width - half - 2, x)), Math.max(2, Math.min(height - size - 6, y))];
    ink.fillStyle = back;
    ink.fillRect(Math.round(cx - half), Math.round(cy), Math.round(half * 2), size + 4);
    ink.fillStyle = color;
    ink.textAlign = "center"; ink.textBaseline = "middle";
    ink.fillText(text, Math.round(cx), Math.round(cy + size / 2 + 2.5));
  };
  hands.forEach((hand, n) => {
    const { x, y } = spots[n];
    const [cx, foot, top] = [(x + 0.5) * T * scale, (y + 0.72) * T * scale, (y - 0.62) * T * scale];
    tag(hand.name, cx, foot, "#0b0f22", hand.state === "stopped" ? "#8a95c8" : person(hand.face).ink);
    const sign = { asking: ["?", "#f5c93b", "#14182f"], done: ["✓", "#0b0f22", "#7fd08a"], failed: ["!", "#ff938b", "#14182f"], thinking: ["…", "#0b0f22", "#8fb8ff"], asleep: ["z", "transparent", "#8a95c8"], paused: ["z", "transparent", "#8a95c8"], waiting: ["…", "transparent", "#8a95c8"], working: null, stopped: null }[hand.state];
    if (sign) tag(sign[0], cx + 13 * (scale / 2), top - 6, sign[1], sign[2], 12);
  });
  if (asleep && !says) tag("z z", (boss.x + 1) * T * scale, (boss.y - 0.8) * T * scale, "transparent", "#ffe26b", 12);
  if (says && swing >= 1) tag(says, (boss.x + 0.5) * T * scale, (boss.y - 0.55) * T * scale - 18, "#ffe26b", "#1c1e2c", 12);
  if (struck >= 0 && spots[struck]) { ink.save(); const k = Math.min(1, width / 420); ink.translate(Math.max(58 * k + 20, Math.min(width - 58 * k - 20, (spots[struck].x + 0.5) * T * scale)), Math.max(44, (spots[struck].y - 0.4) * T * scale)); ink.scale(k, k); drawBang(ink, "CHÁT!", 0, 0, swing); ink.restore(); }
}
