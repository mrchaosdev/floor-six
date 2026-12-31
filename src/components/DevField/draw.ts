import { chance, corn, drawBang, drawDev, drawHead, drawWhip, type Boss } from "@/scene/night";
import { isLit, moonOf } from "@/scene/moon";
import { T } from "@/scene/world";
import type { Role } from "@/team/staff";
import { drawBody, drawHat } from "@/scene/dressed";
import type { Outfit } from "@/dev/clothes";
import type { AgentState } from "@/dev/wire";
import { HAT, dotsIn, dotsOf, type Dot } from "./items";

/** How high the sky is, in pixels of the desk. */
export const SKY = 24;
/** In tiles: where they stand, how far they may walk to the right, and the path that he walks along. */
const STAND = 0.3, WALK = 0.75, PATH = 1.95;

/** Somebody in the field. `ripe` goes from 0, only just sown, over 4, part of the result, to 5, harvested because the person took it. `idle` has no job at all. */
export type Hand = { id: string; face: Role; ink: string; state: AgentState | "idle"; ripe: number; red: boolean; items: string[]; outfit: Outfit };
/** What an agent does besides their work: since when they are there, jump, or run for it. */
export type Mood = { born: number; happy: number; scared: number };
export type Shape = { width: number; height: number; row: number; scale: number };

/** Large where there is room for heads and tools, one step smaller where there is not. */
export const scaleFor = (width: number, row: number) => (width >= 330 && row >= 84 ? 3 : 2.5);
/** Where the words of a row begin. */
export const wordsAt = (scale: number) => Math.round((PATH + 1.12) * T * scale);
/** What is left for the corn under three lines of words. */
export const under = (row: number) => Math.max(8, Math.min(26, row - 66));
/** Where the feet of number `n` are, in tiles. */
export const spotOf = ({ row, scale }: Shape, n: number) => ({ x: STAND, y: (SKY + row * (n + 0.56)) / (T * scale) });
export const pathOf = (shape: Shape, n: number) => ({ x: PATH, y: spotOf(shape, n).y + 0.1 });

/** A plant that somebody looks after: a sprout, leaves, and at the end cobs. */
function plant(ink: CanvasRenderingContext2D, x: number, foot: number, ripe: number, most: number) {
  const fill = (color: string, dx: number, dy: number, w: number, h: number) => { ink.fillStyle = color; ink.fillRect(Math.round(x + dx), Math.round(foot + dy), w, h); };
  if (ripe < 2) {
    const tall = Math.min(most, ripe ? 6 : 3);
    fill("#4c9a40", 0, -tall, 1, tall); fill("#7ed05c", -1, -tall, 1, 1); fill("#7ed05c", 1, -tall - 1, 1, 1);
    if (ripe) { fill("#66b04a", -2, -tall + 2, 2, 1); fill("#66b04a", 1, -tall + 3, 2, 1); }
    return;
  }
  if (ripe > 4) { fill("#8a6a45", 0, -4, 2, 4); fill("#c9a35f", 0, -4, 2, 1); return; }
  const tall = Math.min(most, [0, 0, 11, 16, 20][ripe]);
  corn(ink, Math.round(x), Math.round(foot), tall, false);
  // Green cobs until it is in the project.
  if (ripe < 4) { fill("#7ed05c", 2, -Math.round(tall * 0.55), 2, 4); fill("#66b04a", 0, -tall - 3, 2, 3); }
}

/** The ground: sky, soil, the path, a board for the words, and corn that grows with the work. Painted again only when one of those changes. */
export function paintGround(ink: CanvasRenderingContext2D, shape: Shape, hands: Hand[]) {
  const { scale } = shape;
  const [wide, high] = [shape.width / scale, shape.height / scale];
  const fill = (color: string, x: number, y: number, w: number, h: number) => { ink.fillStyle = color; ink.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  ink.save();
  ink.scale(scale, scale);
  const sky = SKY / scale;
  fill("#4a3336", 0, 0, wide + 1, high + 1);
  for (let y = 0; y < high / 4; y++) for (let x = 0; x < wide / 8; x++) { const n = chance(x, y); if (y % 2) fill(n > 0.5 ? "#573d3f" : "#513840", x * 8, y * 4, 8, 3); if (n > 0.92) fill("#75565a", x * 8 + 2, y * 4 + 1, 2, 1); }
  // The path is trodden light.
  fill("#7a5a50", PATH * T, sky, T, high);
  for (let i = 0; i < high / 2; i++) fill(chance(i, 8) > 0.5 ? "#8d6b5e" : "#6b4d46", (PATH + chance(i, 4) * 0.9) * T, sky + chance(i, 6) * high, 2, 1);
  fill("#0d1230", 0, 0, wide + 1, sky);
  for (let i = 0; i < 40; i++) fill(chance(i, 3) > 0.7 ? "#ffffff" : "#8b96d6", chance(i, 1) * wide, chance(i, 2) * sky * 0.7, 1, 1);
  // The same moon as outside.
  const middle = wide * 0.5, phase = moonOf(Date.now());
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y < 12) fill(isLit(x / 3.4, y / 3.4, phase) ? "#fff3c4" : "#262f5c", middle + x, 4 + y, 1, 1);
  for (let x = 0; x < wide / 5; x++) corn(ink, x * 5 + Math.floor(chance(x, 9) * 3), Math.round(sky + 1), 3 + Math.floor(chance(x, 5) * 3), true);
  const words = wordsAt(scale) / scale;
  hands.forEach(({ ripe, red, state }, n) => {
    const top = (SKY + shape.row * n) / scale, foot = (SKY + shape.row * (n + 1)) / scale - 1, tall = foot - top;
    fill("#3a272b", 0, foot, wide + 1, 1);
    const shown = state === "stopped" ? -1 : ripe;
    // Behind whoever looks after it.
    for (let i = 0; i < 5; i++) if (shown < 0) fill("#8a6a45", 3 + i * 6.4, top + tall * 0.5, 2, 2); else plant(ink, 3 + i * 6.4, top + tall * 0.56 + (i % 2), shown, tall * 0.56 - 4);
    // What came off the field, in a basket.
    if (shown > 4) { const [x, y] = [3, top + tall * 0.56 + 6]; for (let i = 0; i < 6; i++) { fill("#f5c93b", x + 1 + i * 2, y - 8 + (i % 3), 2, 5); fill("#66b04a", x + 1 + i * 2, y - 5 + (i % 3), 1, 2); } fill("#a8683a", x, y - 4, 14, 5); fill("#7d5231", x, y - 2, 14, 1); }
    // A board to read from, on two posts.
    const end = foot - under(shape.row) / scale;
    fill("#7d5231", words + 4, end, 2, foot - end); fill("#7d5231", wide - 9, end, 2, foot - end);
    const wood = red || state === "failed" ? ["#5a2329", "#ff7b70"] : state === "asking" ? ["#4d3c14", "#ffd84d"] : ["#2a1b1e", "#8a5c38"];
    fill(wood[1], words - 1, top + 1, wide - words - 2, end - top); fill(wood[0], words, top + 2, wide - words - 4, end - top - 2);
    for (let i = 0; i < (wide - words) / 7; i++) if (i * 7 > 7 && i * 7 < wide - words - 11 && shown >= 0) plant(ink, words + i * 7, foot, shown, Math.max(2, under(shape.row) / scale - 4));
  });
  // Nobody works below the last row, so the corn stands high there.
  const end = (SKY + shape.row * hands.length) / scale;
  for (let y = end + 14; y < high + 14; y += 9) for (let i = 0; i < wide / 7; i++) corn(ink, Math.round(i * 7 + (Math.round(y) % 2) * 3), Math.round(y), 9 + Math.floor(chance(i, y) * 4), chance(i, y + 1) > 0.4);
  ink.restore();
}

const BUFFALO = ["h..........h......", ".hh......hh.......", "...bbbbbb.........", "..bbwbbwbb...bbbb.", "..bbbbbbbbbbbbbbbb", "...bggggbbbbbbbbbb", "....bbbbbbbbbbbbbb", "......bbbbbbbbbbb.", "......bb.bb.bb.bb."];
const SKIN: Record<string, string> = { h: "#e8dcc0", b: "#5d5a70", w: "#ffffff", g: "#8a86a0" };
const beast: Dot[] = BUFFALO.flatMap((row, y) => [...row].flatMap((letter, x) => (SKIN[letter] ? [{ x, y, color: SKIN[letter] }] : [])));

type Scene = {
  shape: Shape; hands: Hand[]; moods: Map<string, Mood>; boss: Boss; swing: number; struck: number; says: string; asleep: boolean; strike: boolean; time: number; still: boolean; bang: string;
  /** How far the buffalo is across the field, from 0 to 1, and in which row. */
  buffalo: { far: number; row: number } | null; /** Everybody dances. */ party: boolean;
  /** How hard it rains, from 0 to 1. */ wet: number;
};

/** Everybody who moves. This lies over the words, so the whip can fly in front of them. */
export function drawPeople(ink: CanvasRenderingContext2D, city: CanvasImageSource, dev: HTMLCanvasElement, { shape, hands, moods, boss, swing, struck, says, asleep, strike, time, still, bang, buffalo, party, wet }: Scene) {
  const { scale } = shape, CELL = T * scale;
  ink.clearRect(0, 0, shape.width, shape.height);
  ink.save();
  ink.scale(scale, scale);
  const pool = (x: number, y: number, size: number, color: string) => { const glow = ink.createRadialGradient(x * T, y * T, 0, x * T, y * T, size * T); glow.addColorStop(0, color); glow.addColorStop(1, "transparent"); ink.fillStyle = glow; ink.fillRect((x - size) * T, (y - size) * T, size * 2 * T, size * 2 * T); };
  const dots = (all: Dot[], x: number, y: number, flip = false) => { for (const dot of all) { ink.fillStyle = dot.color; ink.fillRect(Math.round(x) + (flip ? 7 - dot.x : dot.x), Math.round(y) + dot.y, 1, 1); } };
  const tags: { n: number; x: number; y: number }[] = [];
  const things = hands.map((hand, n) => ({ y: spotOf(shape, n).y, draw: () => {
    const { y } = spotOf(shape, n), mood = moods.get(hand.id);
    const age = mood ? time - mood.born : Infinity, scared = !still && mood !== undefined && time - mood.scared < 1500 && time > mood.scared, happy = !still && mood !== undefined && time - mood.happy < 1100;
    const off = strike && hand.state !== "asking" && hand.state !== "failed";
    const walks = !still && !off && !asleep && (scared || hand.state === "working" || hand.state === "idle");
    // To and fro along the corn: fast from the whip, slowly when there is nothing to do.
    const pace = scared ? 130 : hand.state === "idle" ? 3400 : 1500, turn = time / pace + n * 1.7;
    const x = STAND + (walks ? WALK * (0.5 + 0.5 * Math.sin(turn)) : 0.15);
    const speed = Math.cos(turn), rests = walks && !scared && Math.abs(speed) < 0.45;
    const digs = rests && hand.state === "working";
    const face = !walks || (rests && !digs) ? "down" : digs ? "up" : speed > 0 ? "right" : "left";
    const step = walks && !rests ? 1 + (Math.floor(time / (scared ? 70 : 170)) % 2) : 0;
    const fall = age < 1300 && !still ? (1 - age / 1300) * 5 : 0;
    const jump = struck === n && swing > 0.42 && swing < 0.95 ? Math.sin(((swing - 0.42) / 0.53) * Math.PI) * 0.55 : (party || happy) && !still ? Math.abs(Math.sin(time / 130 + n)) * 0.3 : hand.state === "asking" && !still ? Math.abs(Math.sin(time / 240)) * 0.2 : 0;
    const lift = jump + fall + (digs ? (Math.floor(time / 200) % 2) / T : 0);
    tags.push({ n, x, y: y - lift });
    if (!off && !asleep && ["working", "thinking"].includes(hand.state)) pool(x + 0.5, y, 1.1, "rgba(120,225,255,.25)");
    ink.fillStyle = "rgba(20,10,16,.35)"; ink.fillRect(Math.round(x * T) + 3, Math.round((y + 0.6) * T), 10, 2);
    ink.globalAlpha = hand.state === "stopped" ? 0.4 : 1;
    drawBody(ink, city, hand.face, hand.outfit, face, step, x * T, (y - 0.35 - lift) * T);
    const shut = off || (asleep && !party) || ["paused", "stopped"].includes(hand.state) || (!still && Math.floor(time / 170 + n * 7) % 19 === 0);
    drawHead(ink, hand.ink, face, x, y - 0.42 - lift, shut);
    drawHat(ink, hand.outfit.hat, x * T, (y - 0.42 - lift) * T);
    // A hat to come down with.
    if (fall) dots(dotsIn(HAT), x * T + 4, (y - 1.15 - lift) * T);
    hand.items.slice(0, 2).forEach((id, at) => dots(dotsOf(id), x * T + (at ? -5 : 12), (y - 0.1 - lift) * T + (digs ? Math.floor(time / 200) % 2 : 0) * 2, at === 1));
    ink.globalAlpha = 1;
  } }));
  things.push({ y: boss.y, draw: () => { pool(boss.x + 0.5, boss.y + 0.3, 1.2, "rgba(255,200,110,.25)"); drawDev(ink, dev, boss, swing); } });
  if (buffalo) {
    const x = (shape.width / scale + 20) * (1 - buffalo.far) - 20, foot = (SKY + shape.row * (buffalo.row + 1)) / scale - 1;
    things.push({ y: foot / T, draw: () => { for (const { x: dx, y: dy, color } of beast) { ink.fillStyle = color; ink.fillRect(Math.round(x) + dx, Math.round(foot) - 9 + dy - (dy === 8 && (dx + Math.floor(time / 260)) % 3 === 0 ? 1 : 0), 1, 1); } } });
  }
  things.sort((a, b) => a.y - b.y).forEach(({ draw }) => draw());
  if (struck >= 0) drawWhip(ink, boss, spotOf(shape, struck), swing);
  if (wet) {
    const [wide, high] = [shape.width / scale, shape.height / scale];
    ink.fillStyle = "rgba(150,190,255,.45)";
    for (let i = 0; i < wet * 70; i++) { const y = (chance(i, 1) * high + time * (0.13 + chance(i, 2) * 0.06)) % high; ink.fillRect(Math.round((chance(i, 3) * wide + wide - y * 0.18) % wide), Math.round(y), 1, 4); }
  }
  ink.restore();

  // Letters keep their size, and his stay left of the words where they can.
  const words = wordsAt(scale);
  const tag = (text: string, x: number, y: number, back: string, color: string) => {
    ink.font = '600 12px "Bai Jamjuree",sans-serif';
    const long = ink.measureText(text).width + 8;
    const [left, top] = [Math.round(Math.max(3, Math.min(Math.max(3, words - 6 - long), x - long / 2))), Math.round(Math.max(2, y))];
    ink.fillStyle = back;
    ink.fillRect(left, top, Math.round(long), 16);
    ink.fillStyle = color;
    ink.textAlign = "left"; ink.textBaseline = "middle";
    ink.fillText(text, left + 4, top + 9);
  };
  for (const { n, x, y } of tags) {
    const { state } = hands[n], cx = (x + 0.5) * CELL, top = (y - 0.62) * CELL - 16;
    if (strike && !["asking", "failed", "stopped"].includes(state)) tag("429", cx, top, "#0b0f22", "#ff938b");
    else if (state === "asking") tag("?", cx, top, "#f5c93b", "#14182f");
    else if ((asleep && !party) || state === "paused") tag("z", cx + 14, top + 6 - (still ? 0 : (Math.floor(time / 1000 + n * 0.4) % 3) * 3), "transparent", "#cdd5f7");
  }
  const [bx, by] = [(boss.x + 0.5) * CELL, (boss.y - 0.62) * CELL - 16];
  if (asleep && !says) tag("z z", bx, by, "transparent", "#ffe26b");
  if (says && swing >= 1 && !strike) tag(says, bx, by, "#ffe26b", "#1c1e2c");
  if (struck >= 0) { const { y } = spotOf(shape, struck); ink.save(); ink.translate(words * 0.62, Math.max(34, (y - 0.2) * CELL)); ink.scale(0.85, 0.85); drawBang(ink, bang, 0, 0, swing); ink.restore(); }
}
