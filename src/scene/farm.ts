import { EDGE, H, T, W, deskList } from "./world";

const TONE: Record<string, string> = {
  k: "#2a1a12", g: "#5a5560", G: "#767180", h: "#d9cfae", w: "#ffffff", s: "#f0b98a", S: "#d8925f", r: "#b3261e", R: "#d8432f", y: "#f2c94c", n: "#7a4a28", N: "#a86b3a", b: "#2b2b38", e: "#ecd08a", E: "#c9a255",
};
const BUFFALO = [
  "hh........hh............",
  ".hhh....hhh.............",
  "..hgggggGh..............",
  "..ggggggggGGGGGGGGGGg...",
  "..gkggkggGGGGGGGGGGGGg..",
  "..ggggggGGGGGGGGGGGGGgg.",
  "...gGGggggGGGGGGGGGGGg.g",
  "...gkkg.ggGGGGGGGGGGgg.g",
  "....gg..gggggggggggggg..",
  "........gg.gg....gg.gg..",
  "........gg.gg....gg.gg..",
  "........kk.kk....kk.kk..",
];
/** Phú Ông on his bed. He does nothing, and he does it all day. */
const LANDLORD = [
  "......bbbbbb........",
  ".....bbbbbbbb.......",
  ".....ssssssss.......",
  ".....skssssks.......",
  ".....sskkkkss.......",
  "......ssssss........",
  "....rrrryyrrrr......",
  "...rrrRryyrRrrr.....",
  "..srrRRRyyRRRrrs....",
  "..ssrRRRyyRRRrss....",
  "...srrRRyyRRrrs.....",
  "NNNNNNNNNNNNNNNNNNNN",
  "nnnnnnnnnnnnnnnnnnnn",
  ".n................n.",
];
const FAN = ["..ee..", ".eEEe.", "eEeeEe", ".eEEe.", "..NN..", "..NN.."];
const stamp = (ink: CanvasRenderingContext2D, art: string[], x: number, y: number) => {
  art.forEach((row, j) => [...row].forEach((c, i) => { if (TONE[c]) { ink.fillStyle = TONE[c]; ink.fillRect(Math.round(x * T) + i, Math.round(y * T) + j, 1, 1); } }));
};
/** Always the same “random” number for the same spot. */
const chance = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

/** The yard, painted once: brick, paddies for desks, a bamboo bed to meet round and water jars. */
export function paintFarm() {
  const canvas = document.createElement("canvas");
  canvas.width = (W + EDGE * 2) * T;
  canvas.height = (H + EDGE * 2) * T;
  const ink = canvas.getContext("2d")!;
  ink.translate(EDGE * T, EDGE * T);
  const fill = (color: string, x: number, y: number, w: number, h: number) => { ink.fillStyle = color; ink.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const [left, wide] = [-EDGE * T, (W + EDGE * 2) * T];

  // Bát Tràng brick
  fill("#7d3d29", left, 0, wide, (H + EDGE) * T);
  for (let y = 0; y < (H + EDGE) * 2; y++) for (let x = -EDGE * 2; x < (W + EDGE) * 2; x++) fill(["#a2563b", "#99503a", "#ab6044", "#93492f"][Math.floor(chance(x, y) * 4)], x * 8 + 1, y * 8 + 1, 7, 7);
  // The house: thatch, wooden doors, a red board over the middle one
  fill("#5a3420", left, -EDGE * T, wide, (EDGE + 1.5) * T);
  for (let x = left / 4; x < (left + wide) / 4; x++) for (let row = 0; row < 3; row++) fill(chance(x, row) > 0.5 ? "#d2a64e" : "#b98a38", x * 4, -EDGE * T + (EDGE * T - 4) * (row ? 1 : 0) + (row ? row * 5 - 5 : 0), 4, row ? 5 : EDGE * T - 4);
  fill("#8d6526", left, 7, wide, 1);
  for (let x = -EDGE; x < W + EDGE; x++) { fill("#6d4128", x * T + 1, 9, 14, 14); fill("#4b2a18", x * T + 7, 9, 1, 14); }
  fill("#3d2114", left, 1.5 * T - 1, wide, 2);
  fill("#7a1f14", 7.6 * T, 3, 3.8 * T, 10); fill("#b3261e", 7.6 * T + 1, 4, 3.8 * T - 2, 8);
  for (let i = 0; i < 4; i++) { fill("#f2c94c", (8 + i * 0.85) * T, 6, 6, 1); fill("#f2c94c", (8 + i * 0.85) * T + 2, 5, 2, 6); }
  // Water jars, for whoever has to wait
  for (let i = 0; i < 3; i++) { const x = (11 + i) * T; fill("#2a1a12", x + 2, 13, 12, 12); fill("#8a4b2a", x + 3, 14, 10, 10); fill("#b0683d", x + 4, 15, 3, 7); fill("#5fa6b8", x + 4, 13, 8, 2); }
  // Gate
  fill("#d8432f", 8 * T, H * T - 6, 2 * T, 6); fill("#f2c94c", 8 * T, H * T - 7, 2 * T, 1);
  // Bamboo bed with a teapot
  fill("#2a1a12", 8 * T - 1, 3 * T - 1, 3 * T + 2, 30); fill("#c9a255", 8 * T, 3 * T, 3 * T, 24);
  for (let i = 0; i < 12; i++) fill("#a98138", 8 * T + i * 4 + 3, 3 * T, 1, 24);
  fill("#7a4a28", 8 * T, 3 * T + 24, 3 * T, 3); fill("#2a1a12", 9 * T + 3, 3 * T + 8, 10, 8); fill("#eef3ee", 9 * T + 4, 3 * T + 9, 7, 6); fill("#3f6fb0", 9 * T + 5, 3 * T + 11, 5, 1);
  // Everybody has a paddy in place of a desk
  for (const [, [x, y]] of deskList()) {
    fill("#5b3a22", x * T - 2, y * T - 4, 2 * T + 4, T + 4); fill("#8a6a3c", x * T - 1, y * T - 3, 2 * T + 2, T + 2); fill("#4c8fa0", x * T + 1, y * T - 1, 2 * T - 2, T - 2);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const [px, py] = [x * T + 3 + i * 4, y * T + j * 6]; fill("#3e7a2c", px, py + 1, 1, 4); fill("#7fb83d", px + 1, py - 1, 1, 5); fill("#5c9a34", px + 2, py + 1, 1, 3); }
  }
  stamp(ink, LANDLORD, 14.9, 0.2);
  return canvas;
}

/** The parts of the yard that move: the fan, the buffalo’s tail and its chewing. */
export function drawFarm(ink: CanvasRenderingContext2D, time: number, still: boolean) {
  const beat = still ? 0 : Math.floor(time / 260);
  stamp(ink, FAN, 16.0 + (beat % 2) * 0.1, 0.3 + (beat % 2) * 0.12);
  stamp(ink, BUFFALO, 2.2, 7.9 + (beat % 8 === 0 ? 1 / T : 0));
  ink.fillStyle = TONE.g;
  ink.fillRect(Math.round(2.2 * T) + 23, Math.round(7.9 * T) + 8, 1, 2 + (beat % 3));
}

/** A cone hat for the hands, a black turban for the steward. */
export function drawHat(ink: CanvasRenderingContext2D, lead: boolean, x: number, y: number) {
  const [px, py] = [Math.round(x * T), Math.round(y * T)];
  const rows = lead ? [[4, 8], [3, 10], [3, 10]] : [[7, 2], [5, 6], [3, 10], [1, 14], [0, 16]];
  rows.forEach(([from, wide], i) => {
    ink.fillStyle = lead ? (i === 1 ? "#4a4a5e" : "#1f1f2a") : i === rows.length - 1 ? "#a97f38" : "#ecd08a";
    ink.fillRect(px + from, py + i, wide, 1);
    if (!lead && i > 0 && i < 4) { ink.fillStyle = "#cfa958"; ink.fillRect(px + from + Math.floor(wide * 0.65), py + i, 1, 1); }
  });
}
