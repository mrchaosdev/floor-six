import type { Brag } from "@/dev/brag";
import type { DevWords } from "@/content/dev";
import type { Hand } from "../DevField/draw";
import { chance, corn, dressDev, drawDev, drawHead } from "@/scene/night";
import { T } from "@/scene/world";
import { drawBody, drawHat } from "@/scene/dressed";

/** The size that chats and social pages show as a whole. */
export const WIDE = 1200, HIGH = 630;
/** One pixel of the drawing, and where the ground begins in such pixels. */
const DOT = 5, GROUND = 73;
const SHOWN = 7;

export type Photo = { brag: Brag; hands: (Pick<Hand, "id" | "face" | "ink" | "outfit"> & { name: string })[]; say: DevWords["photo"]; price: string; demo: boolean };

/** The team in front of their corn, and above it what they did. */
export function drawPhoto(ink: CanvasRenderingContext2D, city: CanvasImageSource, { brag, hands, say, price, demo }: Photo) {
  const [wide, high] = [WIDE / DOT, HIGH / DOT];
  const fill = (color: string, x: number, y: number, w: number, h: number) => { ink.fillStyle = color; ink.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  ink.imageSmoothingEnabled = false;
  ink.save();
  ink.scale(DOT, DOT);
  fill("#0d1230", 0, 0, wide, high);
  // No stars between the words.
  for (let i = 0; i < 140; i++) { const [x, y] = [chance(i, 1) * wide, chance(i, 2) * GROUND]; if (x > 168 || y < 7) fill(chance(i, 3) > 0.7 ? "#ffffff" : "#5d679f", x, y, 1, 1); }
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (x * x + y * y < 84 && (x - 5) ** 2 + (y + 3) ** 2 > 62) fill("#fff3c4", wide - 20 + x, 17 + y, 1, 1);
  for (let x = 0; x < wide / 5; x++) corn(ink, x * 5 + Math.floor(chance(x, 9) * 3), GROUND + 3, 8 + Math.floor(chance(x, 5) * 7), true);
  fill("#4a3336", 0, GROUND + 3, wide, high);
  for (let y = 0; y < 12; y++) for (let x = 0; x < wide / 8; x++) { const n = chance(x, y); if (y % 2) fill(n > 0.5 ? "#573d3f" : "#513840", x * 8, GROUND + 3 + y * 4, 8, 3); if (n > 0.92) fill("#75565a", x * 8 + 2, GROUND + 4 + y * 4, 2, 1); }
  for (let x = 0; x < wide / 7; x++) corn(ink, x * 7 + 2, GROUND + 13 + (x % 2), 17 + Math.floor(chance(x, 7) * 4), false);

  // Him first, then the team.
  const team = hands.slice(0, SHOWN), step = Math.min(34, (wide - 24) / (team.length + 1)), left = (wide - step * team.length - T) / 2, feet = GROUND + 32;
  const shade = (x: number) => { ink.fillStyle = "rgba(20,10,16,.4)"; ink.fillRect(Math.round(x) + 2, feet - 2, 12, 2); };
  shade(left);
  drawDev(ink, dressDev(city), { x: left / T, y: (feet - T) / T + 0.35, face: "down", step: 0 }, 1);
  team.forEach(({ face, ink: color, outfit }, n) => {
    const x = Math.round(left + step * (n + 1)), y = feet - T - (n % 2);
    shade(x);
    drawBody(ink, city, face, outfit, "down", 0, x, y);
    drawHead(ink, color, "down", x / T, y / T - 0.07, false);
    drawHat(ink, outfit.hat, x, y - 1);
  });
  ink.restore();

  const text = (words: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left") => { ink.font = font; ink.fillStyle = color; ink.textAlign = align; ink.textBaseline = "alphabetic"; ink.fillText(words, x, y); };
  const body = '"Bai Jamjuree",sans-serif', big = "Handjet,sans-serif";
  team.forEach(({ name, ink: color }, n) => text(name, (left + step * (n + 1) + T / 2) * DOT, (feet + 6) * DOT + 4, `600 20px ${body}`, color, "center"));

  text(say.head(brag.minutes), 56, 122, `700 104px ${big}`, "#ffe26b");
  text(say.under(brag.hands), 58, 168, `500 28px ${body}`, "#cdd5f7");
  const facts: [string, string][] = [[String(brag.files), say.files], [`+${brag.added} −${brag.removed}`, say.lines], [String(brag.back), say.back], [String(brag.red), say.red], ...(brag.usd === null ? [] : [[price, say.price] as [string, string]])];
  let x = 58;
  for (const [number, what] of facts) {
    text(number, x, 250, `700 54px ${big}`, "#ffffff");
    const long = ink.measureText(number).width;
    text(what, x, 282, `500 20px ${body}`, "#96a1d2");
    x += Math.max(long, ink.measureText(what).width) + 44;
  }
  text(`3AM${demo ? `, ${say.demo}` : ""}`, WIDE - 36, HIGH - 22, `600 20px ${body}`, "#e8c9b0", "right");
  text("github.com/mrchaosdev/floor-six", 36, HIGH - 22, `500 18px ${body}`, "#c9a894");
}
