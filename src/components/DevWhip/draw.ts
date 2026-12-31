import { drawBang, drawDev, drawHead, drawWhip } from "@/scene/night";
import { T } from "@/scene/world";
import type { Role } from "@/team/staff";
import { drawBody, drawHat } from "@/scene/dressed";
import type { Outfit } from "@/dev/clothes";

/** How high the strip is, and how large its people, in pixels of the desk. */
export const HIGH = 88;
const SCALE = 3, CELL = T * SCALE;
/** In tiles: how low both stand, which is on the edge of the box, and how far each is from their own end. Both are the same, so neither end weighs more. */
const FEET = HIGH / CELL - 0.65, EDGE = 0.1;

export type Strip = { width: number; face: Role; ink: string; outfit: Outfit; /** From 0 to 1, and 1 when nothing flies. */ swing: number; time: number; still: boolean; shout: string; answer: string; bang: string };

/** Somebody works at the left end, he stands at the right end, and the whip goes all the way across. Nothing is behind them. */
export function drawStrip(ink: CanvasRenderingContext2D, city: CanvasImageSource, dev: HTMLCanvasElement, { width, face, ink: color, outfit, swing, time, still, shout, answer, bang }: Strip) {
  const wide = width / SCALE;
  const fill = (tone: string, x: number, y: number, w: number, h: number) => { ink.fillStyle = tone; ink.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  ink.clearRect(0, 0, width, HIGH);
  ink.save();
  ink.scale(SCALE, SCALE);
  const [left, right] = [EDGE, wide / T - 1 - EDGE];
  const hit = swing > 0.42 && swing < 1, digs = !still && !hit && Math.floor(time / 380) % 2 === 1;
  const lift = hit && !still ? Math.sin(((swing - 0.42) / 0.58) * Math.PI) * 0.34 : 0, y = FEET - lift;
  drawBody(ink, city, face, outfit, "right", digs ? 1 : 0, left * T, (y - 0.35) * T);
  drawHead(ink, color, hit ? "down" : "right", left, y - 0.42 + (digs ? 0.06 : 0), !hit && !still && Math.floor(time / 170) % 23 === 0);
  drawHat(ink, outfit.hat, left * T, (y - 0.42 + (digs ? 0.06 : 0)) * T);
  const boss = { x: right, y: FEET, face: "left" as const, step: 0 };
  drawDev(ink, dev, boss, swing);
  drawWhip(ink, boss, { x: left + 0.35, y: FEET }, swing);
  ink.restore();

  const say = (text: string, end: "left" | "right", back: string, tone: string) => {
    if (!text) return;
    ink.font = '600 12px "Bai Jamjuree",sans-serif';
    const most = width / 2 - (EDGE + 1.1) * CELL;
    const long = Math.min(most, ink.measureText(text).width + 10), x = end === "left" ? (EDGE + 1.1) * CELL : width - (EDGE + 1.1) * CELL - long;
    ink.fillStyle = back; ink.fillRect(Math.round(x), 8, Math.round(long), 18);
    ink.fillStyle = tone; ink.textAlign = "left"; ink.textBaseline = "middle"; ink.fillText(text, Math.round(x) + 5, 18, long - 10);
  };
  if (swing >= 1) { say(answer, "left", "#e6eaff", "#14182f"); say(shout, "right", "#ffe26b", "#1c1e2c"); }
  ink.save(); ink.translate(width / 2, HIGH * 0.62); drawBang(ink, bang, 0, 0, swing); ink.restore();
}
