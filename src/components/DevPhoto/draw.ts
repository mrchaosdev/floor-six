import type { Brag } from "@/dev/brag";
import type { DevWords } from "@/content/dev";
import type { Hand } from "../DevField/draw";
import { PLAYS, momentOf } from "@/dev/clip";
import type { Film } from "@/dev/film";
import { chance, corn, dressDev, drawDev, drawHead, drawWhip } from "@/scene/night";
import { T } from "@/scene/world";
import { drawBody, drawHat } from "@/scene/dressed";

/** The size that chats and social pages show as a whole. */
export const WIDE = 1200, HIGH = 630;
/** One pixel of the drawing, and where the ground begins in such pixels. */
const DOT = 5, GROUND = 73;
const SHOWN = 7;

export type Photo = { brag: Brag; hands: (Pick<Hand, "id" | "face" | "ink" | "outfit"> & { name: string })[]; say: DevWords["photo"]; price: string; demo: boolean };

const wide = WIDE / DOT, high = HIGH / DOT;
const BODY = '"Bai Jamjuree",sans-serif', BIG = "Handjet,sans-serif";
type Ink = CanvasRenderingContext2D;
const text = (ink: Ink, words: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left") => { ink.font = font; ink.fillStyle = color; ink.textAlign = align; ink.textBaseline = "alphabetic"; ink.fillText(words, x, y); };

/** Sky, soil and corn. `tall` is how high the corn in front stands at `x`, in dots. */
function paintBack(ink: Ink, tall: (x: number, n: number) => number) {
  const fill = (color: string, x: number, y: number, w: number, h: number) => { ink.fillStyle = color; ink.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  fill("#0d1230", 0, 0, wide, high);
  // No stars between the words.
  for (let i = 0; i < 140; i++) { const [x, y] = [chance(i, 1) * wide, chance(i, 2) * GROUND]; if (x > 168 || y < 7) fill(chance(i, 3) > 0.7 ? "#ffffff" : "#5d679f", x, y, 1, 1); }
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (x * x + y * y < 84 && (x - 5) ** 2 + (y + 3) ** 2 > 62) fill("#fff3c4", wide - 20 + x, 17 + y, 1, 1);
  for (let x = 0; x < wide / 5; x++) corn(ink, x * 5 + Math.floor(chance(x, 9) * 3), GROUND + 3, 8 + Math.floor(chance(x, 5) * 7), true);
  fill("#4a3336", 0, GROUND + 3, wide, high);
  for (let y = 0; y < 12; y++) for (let x = 0; x < wide / 8; x++) { const n = chance(x, y); if (y % 2) fill(n > 0.5 ? "#573d3f" : "#513840", x * 8, GROUND + 3 + y * 4, 8, 3); if (n > 0.92) fill("#75565a", x * 8 + 2, GROUND + 4 + y * 4, 2, 1); }
  for (let n = 0; n < wide / 7; n++) {
    const x = n * 7 + 2, foot = GROUND + 13 + (n % 2), size = Math.round(tall(x, n));
    if (size > 8) corn(ink, x, foot, size, false);
    else { fill("#4c9a40", x, foot - size, 1, size); fill("#7ed05c", x - 1, foot - size, 1, 1); fill("#7ed05c", x + 1, foot - size - 1, 1, 1); }
  }
}

/** Where everybody stands: him first, then the team. */
function placesOf(count: number) {
  const step = Math.min(34, (wide - 24) / (count + 1)), left = (wide - step * count - T) / 2;
  return { left, feet: GROUND + 32, at: (n: number) => Math.round(left + step * (n + 1)), name: (n: number) => (left + step * (n + 1) + T / 2) * DOT };
}
const shade = (ink: Ink, x: number, feet: number) => { ink.fillStyle = "rgba(20,10,16,.4)"; ink.fillRect(Math.round(x) + 2, feet - 2, 12, 2); };
function signed(ink: Ink, { say, demo }: Pick<Photo, "say" | "demo">) {
  text(ink, `3AM${demo ? `, ${say.demo}` : ""}`, WIDE - 36, HIGH - 22, `600 20px ${BODY}`, "#e8c9b0", "right");
  text(ink, "github.com/mrchaosdev/floor-six", 36, HIGH - 22, `500 18px ${BODY}`, "#c9a894");
}
/** Numbers with a word under each, from left to right. */
function numbers(ink: Ink, facts: [string, string][]) {
  let x = 58;
  for (const [number, what] of facts) {
    text(ink, number, x, 250, `700 54px ${BIG}`, "#ffffff");
    const long = ink.measureText(number).width;
    text(ink, what, x, 282, `500 20px ${BODY}`, "#96a1d2");
    x += Math.max(long, ink.measureText(what).width) + 44;
  }
}

/** The team in front of their corn, and above it what they did. */
export function drawPhoto(ink: Ink, city: CanvasImageSource, { brag, hands, say, price, demo }: Photo, dev = dressDev(city)) {
  const team = hands.slice(0, SHOWN), { left, feet, at, name } = placesOf(team.length);
  ink.imageSmoothingEnabled = false;
  ink.save();
  ink.scale(DOT, DOT);
  paintBack(ink, (_, n) => 17 + Math.floor(chance(n, 7) * 4));
  shade(ink, left, feet);
  drawDev(ink, dev, { x: left / T, y: (feet - T) / T + 0.35, face: "down", step: 0 }, 1);
  team.forEach(({ face, ink: color, outfit }, n) => {
    const x = at(n), y = feet - T - (n % 2);
    shade(ink, x, feet);
    drawBody(ink, city, face, outfit, "down", 0, x, y);
    drawHead(ink, color, "down", x / T, y / T - 0.07, false);
    drawHat(ink, outfit.hat, x, y - 1);
  });
  ink.restore();
  team.forEach((hand, n) => text(ink, hand.name, name(n), (feet + 6) * DOT + 4, `600 20px ${BODY}`, hand.ink, "center"));
  text(ink, say.head(brag.minutes), 56, 122, `700 104px ${BIG}`, "#ffe26b");
  text(ink, say.under(brag.hands), 58, 168, `500 28px ${BODY}`, "#cdd5f7");
  numbers(ink, [[String(brag.files), say.files], [`+${brag.added} −${brag.removed}`, say.lines], [String(brag.back), say.back], [String(brag.red), say.red], ...(brag.usd === null ? [] : [[price, say.price] as [string, string]])]);
  signed(ink, { say, demo });
}

/** One picture of the clip, `ms` after it began. The last part of it is the photo. */
export function drawClip(ink: Ink, city: CanvasImageSource, dev: HTMLCanvasElement, film: Film, photo: Photo, ms: number) {
  if (ms >= PLAYS) { drawPhoto(ink, city, photo, dev); return; }
  const { hands, say } = photo, { actors, struck, back, red, part } = momentOf(film, ms);
  const team = hands.slice(0, SHOWN), { left, feet, at, name } = placesOf(team.length);
  const of = (id: string) => actors.find((actor) => actor.id === id);
  ink.imageSmoothingEnabled = false;
  ink.save();
  ink.scale(DOT, DOT);
  // The corn belongs to whoever stands in front of it.
  paintBack(ink, (x, n) => {
    const nearest = team.map((hand, i) => ({ hand, far: Math.abs(at(i) + T / 2 - x) })).sort((a, b) => a.far - b.far)[0];
    return 3 + (nearest ? of(nearest.hand.id)?.grown ?? 0 : part) * (14 + Math.floor(chance(n, 7) * 4));
  });
  shade(ink, left, feet);
  const target = struck ? team.findIndex(({ id }) => id === struck.id) : -1, swing = target >= 0 ? struck!.swing : 1;
  const boss = { x: left / T, y: (feet - T) / T + 0.35, face: swing < 1 ? "right" as const : "down" as const, step: 0 };
  team.forEach(({ id, face, ink: color, outfit }, n) => {
    const actor = of(id), busy = actor?.state === "working", hit = n === target && swing > 0.42;
    const lift = hit ? Math.sin(((swing - 0.42) / 0.58) * Math.PI) * 7 : actor?.sign === "good" ? Math.abs(Math.sin(ms / 110)) * 4 : busy ? Math.floor(ms / 180 + n) % 2 : 0;
    const x = at(n), y = feet - T - (n % 2) - Math.round(lift), way = busy && !hit && !actor?.sign ? "up" : "down";
    shade(ink, x, feet);
    ink.globalAlpha = actor?.state ? 1 : 0.35;
    drawBody(ink, city, face, outfit, way, busy ? 1 + (Math.floor(ms / 180 + n) % 2) : 0, x, y);
    drawHead(ink, color, way, x / T, y / T - 0.07, !actor?.state || actor.state === "waiting");
    drawHat(ink, outfit.hat, x, y - 1);
    ink.globalAlpha = 1;
  });
  drawDev(ink, dev, boss, swing);
  if (target >= 0) drawWhip(ink, boss, { x: at(target) / T, y: boss.y }, swing);
  ink.restore();
  team.forEach((hand, n) => {
    text(ink, hand.name, name(n), (feet + 6) * DOT + 4, `600 20px ${BODY}`, hand.ink, "center");
    const sign = of(hand.id)?.sign;
    if (sign) text(ink, sign === "good" ? "✓" : "!", name(n), (feet - T - 14) * DOT, `700 56px ${BIG}`, sign === "good" ? "#7fd08a" : "#ff938b", "center");
  });
  text(ink, "3AM", 56, 122, `700 104px ${BIG}`, "#ffe26b");
  text(ink, say.under(photo.brag.hands), 58, 168, `500 28px ${BODY}`, "#cdd5f7");
  numbers(ink, [[String(back), say.back], [String(red), say.red]]);
  // How far the job is.
  ink.fillStyle = "#262f5c"; ink.fillRect(0, HIGH - 8, WIDE, 8);
  ink.fillStyle = "#ffe26b"; ink.fillRect(0, HIGH - 8, WIDE * part, 8);
  signed(ink, photo);
}
