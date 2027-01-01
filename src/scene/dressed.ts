import { dye, hatBits, type Bit, type Hat, type Outfit, type Shirt } from "@/dev/clothes";
import { person, type Role, type Six } from "@/team/staff";
import { COLUMN } from "./night";
import { T } from "./world";

/** The colours of the shirt of each of the six on the sheet, light and dark, and the last row where that colour is still a shirt and not a shoe. */
const SHIRT: Record<Six, { light: string[]; dark: string[]; to: number }> = {
  gather: { light: ["66,163,121"], dark: ["54,144,105"], to: 15 },
  analyse: { light: ["194,80,77"], dark: ["165,66,64"], to: 15 },
  lead: { light: ["220,134,82"], dark: ["197,118,82"], to: 12 },
  make1: { light: ["199,123,71"], dark: ["169,103,59"], to: 13 },
  make2: { light: ["145,142,185", "161,157,204"], dark: ["122,119,164"], to: 15 },
  review: { light: ["170,168,189"], dark: ["137,140,166"], to: 15 },
};
/** The head is above this row, and some have hair of the colour of a shirt. */
const NECK = 8;

const sewn = new WeakMap<object, Map<string, HTMLCanvasElement>>();
/** The twelve pictures of one of the six in another shirt. Made once. */
function sew(city: CanvasImageSource, face: Role, shirt: Exclude<Shirt, "usual">) {
  const all = sewn.get(city) ?? new Map<string, HTMLCanvasElement>();
  sewn.set(city, all);
  const key = `${face} ${shirt}`, known = all.get(key);
  if (known) return known;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [4 * T, 3 * T];
  const ink = canvas.getContext("2d", { willReadFrequently: true })!;
  ink.drawImage(city, 23 * T, person(face).row * T, 4 * T, 3 * T, 0, 0, 4 * T, 3 * T);
  const { data } = ink.getImageData(0, 0, 4 * T, 3 * T), { light, dark, to } = SHIRT[face as Six];
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % (4 * T), y = Math.floor(i / 16 / T), color = `${data[i]},${data[i + 1]},${data[i + 2]}`;
    if (!data[i + 3] || y % T < NECK || y % T > to || !(light.includes(color) || dark.includes(color))) continue;
    ink.fillStyle = dye(shirt, x % T, y % T, dark.includes(color), Math.floor(x / T) === COLUMN.down);
    ink.fillRect(x, y, 1, 1);
  }
  all.set(key, canvas);
  return canvas;
}

/** Somebody from the sheet in what they wear, with the upper left corner at `x`, `y` in pixels of the drawing. The head and the hat come after. */
export function drawBody(ink: CanvasRenderingContext2D, city: CanvasImageSource, who: Role, { shirt }: Outfit, face: keyof typeof COLUMN, step: number, x: number, y: number) {
  const own = shirt === "usual";
  ink.drawImage(own ? city : sew(city, who, shirt), ((own ? 23 : 0) + COLUMN[face]) * T, ((own ? person(who).row : 0) + step) * T, T, T, Math.round(x), Math.round(y), T, T);
}

const bits = new Map<Hat, Bit[]>();
/** `x` is the left of the person and `y` the top of the head, in pixels of the drawing. */
export function drawHat(ink: CanvasRenderingContext2D, hat: Hat, x: number, y: number) {
  let all = bits.get(hat);
  if (!all) bits.set(hat, all = hatBits(hat));
  for (const bit of all) { ink.fillStyle = bit.color; ink.fillRect(Math.round(x) + bit.x, Math.round(y) + bit.y, 1, 1); }
}
