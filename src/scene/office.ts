import type { Role } from "../team/staff";
import { EDGE, H, T, W, deskList } from "./world";

const TONE: Record<string, string> = {
  k: "#2b1a10", d: "#44261a", D: "#5c3320", w: "#784527", l: "#a4693c",
  e: "#234638", s: "#2f5d49", S: "#467a5f", g: "#6b9a78", G: "#8db389",
  c: "#efe6c6", C: "#cfc39c", m: "#9aa79a", M: "#6f7f76", r: "#a5392a", R: "#c6553c", b: "#a87b45", B: "#c79a5c", t: "#b5702c",
};

/** A quarter of one cement tile. Mirrored twice it makes the tile, and four tiles make a flower. */
const TILE = [
  "12222222",
  "2122...2",
  "22112222",
  "22111111",
  "2.211111",
  "2.211113",
  "2.211133",
  "22211333",
];
/** The border, from the skirting inwards. */
const BORDER = ["22222222", "22222222", "11111111", "33333333", "11111111", "11122111", "11222211", "12233221", "22333322", "12233221", "11222211", "11122111", "11111111", "33333333", "11111111", "22222222"];
const CEMENT: Record<string, string> = { ".": "#b5b797", 1: "#c8c3a1", 2: "#aab091", 3: "#bca983" };

const THERMOS = ["...kkkk...", "..kccmMk..", "..kccmMk..", ".kkkkkkkk.", "..kcmmMkkk", ".kRRrrrk.k", ".kRrccrk.k", ".kRcrrck.k", ".kRrccrk.k", ".kRRGrrkkk", ".kRrGGrk..", ".kRRrrrk..", ".kRRrrrk..", ".kcmmMMk..", "..kkkkkk.."];
const TEA = ["..........kk............", ".......kkkcckkk.kk......", "cc.cc.k.kccccCkkck.cc.cc", "ct.ct.k.kcssscCcck.ct.ct", "tt.tt..kkcccccCkk..tt.tt", "tt.tt...kkCCCkk....tt.tt", "mmmmmmmmmmmmmmmmmmmmmmmm", ".MMMMMMMMMMMMMMMMMMMMMM."];
const PLANT = [
  "......G.......", "..G...GG...G..", "..GG..GG..GG..", "..sG..sG..Gs..", "...sG.sGG.Gs..", ".G.sG.sGG.Gs..", ".GGsG.sGGGGs..", "..sGsGsGGGs...", "..sGsGsGsGs.G.", "..sGsGsGsGssG.",
  "...sGsGsGssGs.", "...sGsGsGsss..", "...ssGsGssss..", "....sssssss...", "..kkkkkkkkkk..", "..kcCCCCCCMk..", "..kkkkkkkkkk..", "...kcCCCCMk...", "...kssssssk...", "...kcCCCCMk...", "....kCCCMk....", "....kkkkkk....",
];
const PAPERS = [".cccccc", ".cMMMcC", ".cccccC", ".cMMccC", "ccccccC", "CCCCCCk"];
const FOLDERS = ["..kkkkkkkkkk..", ".kBBBBcBBBBbk.", ".kbbbbcbbbbbk.", "kkkkkkckkkkkkk", "kBBBBccBBBBBbk", "kbbbbbcbbbbbbk"];
/** What each of them keeps on the right hand side of the desk. */
const KEPT: Record<Role, string[]> = {
  lead: ["RRRRRRRR", "Rr.RR.rR", "..RccR..", ".RcrrcR.", ".RRccRR.", ".rrrrrr."],
  gather: ["BBBBcBB.", "bbbbcbb.", "BBBBcBBB", "bbbbcbbb", ".BBBcBBB", ".bbbcbbb"],
  analyse: ["llllllll", "lcc..ccl", "lr.rrr.l", "lccc..cl", "lrr.rr.l", "llllllll"],
  make1: ["...c..t.", "...cR.t.", "...cRt..", "...mmmM.", "...mmmM.", "...mmmM."],
  make2: [".......", "..c..c.", "..cttc.", "..cttc.", "..cttc.", ".CCCCCC"],
  review: ["...ll...", "...ll...", "..rrrr..", ".cccccc.", ".cRRRcC.", ".ccccCC."],
  own1: ["..g.g...", ".ggggg..", "..ggg...", "..ddd...", "..ddd...", "..ddd..."],
  own2: [".cccccc.", ".cBBBcC.", ".cccccC.", "..RRR...", "..RRr...", "..RRr..."],
};
/** 3 by 5, one number per row, for the calendar. */
const NUMBER = ["75557", "26227", "71747", "71717", "55711", "74717", "74757", "71122", "75757", "75717"];

type Fill = (color: string, x: number, y: number, w: number, h: number) => void;
const brush = (ink: CanvasRenderingContext2D): Fill => (color, x, y, w, h) => { ink.fillStyle = TONE[color] ?? color; ink.fillRect(Math.round(x), Math.round(y), w, h); };
const stamp = (fill: Fill, art: string[], x: number, y: number) => art.forEach((row, j) => [...row].forEach((c, i) => { if (TONE[c]) fill(c, x + i, y + j, 1, 1); }));
/** Always the same “random” number for the same spot. */
const chance = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

const FLOOR = 24;
const WINDOWS = [-80, -32, 16, 64, 240, 288 + 16, 288 + 64];

/** Louvred shutters folded back, iron bars, and the last sun outside. */
function shutters(fill: Fill, x: number) {
  fill("e", x + 7, -1, 18, 17);
  fill("#ffe9ac", x + 9, 1, 14, 13); fill("#f7cf7c", x + 9, 9, 14, 5);
  for (const [dx, dy, w] of [[9, 10, 4], [12, 11, 6], [19, 9, 4]]) fill("G", x + dx, dy, w, 14 - dy);
  for (const dx of [12, 16, 20]) fill("s", x + dx, 1, 1, 13);
  for (const side of [0, 24]) {
    fill("e", x + side, 0, 8, 15); fill("S", x + side + 1, 1, 6, 13);
    for (let y = 2; y < 13; y += 2) fill(y === 8 ? "S" : "e", x + side + 2, y, 4, 1);
  }
  fill("l", x + 6, 15, 20, 1); fill("d", x + 6, 16, 20, 1);
}

/** What comes through them, leaning with the hour. */
function sunbeam(ink: CanvasRenderingContext2D, x: number) {
  for (let y = 0; y < 62; y++) {
    if (y === 40 || y === 41) continue;
    ink.fillStyle = `rgba(255,217,130,${y < 40 ? 0.42 : 0.42 - (y - 40) * 0.016})`;
    for (const pane of [6, 18]) ink.fillRect(x + pane + Math.floor(y * 0.8), FLOOR + 4 + y, 10, 1);
  }
}

function desk(fill: Fill, x: number, y: number, w: number, h: number) {
  fill("rgba(43,26,16,.3)", x + 1, y + h - 2, w + 2, 3); fill("rgba(43,26,16,.3)", x + w, y + 5, 3, h - 7);
  fill("k", x, y, w, h - 2); fill("k", x + 1, y + h - 2, 3, 2); fill("k", x + w - 4, y + h - 2, 3, 2);
  fill("w", x + 1, y + 1, w - 2, h - 7); fill("l", x + 1, y + 1, w - 2, 1);
  fill("D", x + 1, y + h - 6, w - 2, 3); fill("d", x + 1, y + h - 6, w - 2, 1);
}

/** An old office late in the afternoon, painted once: cement tiles, limewash, shutters, dark wood and a tea tray. */
export function paintOffice() {
  const canvas = document.createElement("canvas");
  canvas.width = (W + EDGE * 2) * T;
  canvas.height = (H + EDGE * 2) * T;
  const ink = canvas.getContext("2d")!;
  ink.translate(EDGE * T, EDGE * T);
  const fill = brush(ink);
  const [left, wide] = [-EDGE * T, (W + EDGE * 2) * T];

  // Patterned tiles in the room, a border round them, plain ones beyond
  for (let y = 1; y < H + EDGE; y++) for (let x = -EDGE; x < W + EDGE; x++) for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
    const depth = Math.min(x === 0 ? i : T, x === W - 1 ? T - 1 - i : T, y === H - 1 ? T - 1 - j : T);
    const beyond = x < 0 || x >= W || y >= H;
    const color = beyond ? (i === 0 || j === 0 ? "2" : ".") : depth < T ? BORDER[depth][(y === H - 1 && depth === T - 1 - j ? i : j) % 8] : TILE[Math.min(j, T - 1 - j)][Math.min(i, T - 1 - i)];
    fill(CEMENT[color], x * T + i, y * T + j, 1, 1);
  }

  // Limewash over a green dado
  fill("#d9ab4e", left, left, wide, EDGE * T + FLOOR);
  fill("#e9d9ad", left, left, wide, EDGE * T - 19); fill("s", left, -19, wide, 1);
  for (let i = 0; i < 900; i++) fill(chance(i, 7) > 0.5 ? "rgba(150,95,20,.12)" : "rgba(255,240,190,.14)", left + chance(i, 1) * wide, left + chance(i, 2) * (EDGE * T + 14), 2 + Math.floor(chance(i, 3) * 6), 1);
  fill("s", left, 13, wide, 1); fill("g", left, 14, wide, 8); fill("e", left, 22, wide, 2);
  for (const x of WINDOWS) shutters(fill, x);
  ink.fillStyle = "rgba(43,26,16,.28)"; ink.fillRect(left, FLOOR, wide, 3);
  for (const x of WINDOWS) sunbeam(ink, x);

  stamp(fill, PLANT, 1, 8);
  // Filing cabinet with the files that no longer fit
  fill("k", 101, 9, 18, 22); fill("M", 102, 10, 16, 20); fill("m", 102, 10, 15, 1);
  for (const y of [12, 18, 24]) { fill("k", 102, y - 1, 16, 1); fill("m", 103, y, 14, 1); fill("c", 107, y + 2, 6, 2); }
  stamp(fill, FOLDERS, 103, 3);
  // Tear-off calendar: Sundays are red
  const today = new Date();
  fill("d", 129, 1, 13, 15); fill("r", 130, 2, 11, 2); fill("c", 130, 4, 11, 10); fill("C", 130, 14, 11, 1);
  [...String(today.getDate()).padStart(2, "0")].forEach((n, i) => [...NUMBER[Number(n)]].forEach((row, j) => { for (let b = 0; b < 3; b++) if (Number(row) & (4 >> b)) fill(today.getDay() ? "e" : "r", 132 + i * 4 + b, 7 + j, 1, 1); }));
  // Five o’clock
  [5, 7, 9, 11, 11, 11, 11, 11, 9, 7, 5].forEach((w, y) => { fill("d", 156 - (w - 1) / 2, 1 + y, w, 1); if (y && y < 10) fill("c", 157 - (w - 1) / 2, 1 + y, w - 2, 1); });
  fill("k", 156, 3, 1, 4); fill("r", 157, 7, 1, 1); fill("r", 157, 8, 1, 1); fill("r", 158, 9, 1, 1);

  // Tea, for whoever has to wait
  desk(fill, 168, 16, 64, 17);
  for (let i = 0; i < 4; i++) { fill("d", 170 + i * 15, 21, 15, 9); fill("D", 170 + i * 15, 22, 14, 8); fill("l", i % 2 ? 172 + i * 15 : 181 + i * 15, 25, 1, 2); }
  stamp(fill, THERMOS, 174, 5); stamp(fill, TEA, 192, 12);

  desk(fill, 8 * T, 3 * T, 3 * T, 28);
  stamp(fill, PAPERS, 8 * T + 3, 3 * T + 4); stamp(fill, TEA, 8 * T + 12, 3 * T + 8); stamp(fill, PAPERS, 11 * T - 10, 3 * T + 13);
  for (const [role, [x, y]] of deskList()) {
    desk(fill, x * T, y * T, 2 * T, T);
    stamp(fill, PAPERS, x * T + 2, y * T + 2);
    stamp(fill, KEPT[role], x * T + 23, y * T + 3);
  }
  // Doormat
  fill("d", 8 * T, H * T - 10, 2 * T, 9); fill("b", 8 * T + 1, H * T - 9, 2 * T - 2, 7); fill("e", 8 * T + 3, H * T - 8, 2 * T - 6, 5); fill("b", 8 * T + 4, H * T - 7, 2 * T - 8, 3);
  // One lamp for everything: warm, and lower away from the windows
  ink.globalCompositeOperation = "multiply";
  const dusk = ink.createLinearGradient(0, FLOOR, 0, (H + 3) * T);
  dusk.addColorStop(0, "#fff2d6"); dusk.addColorStop(1, "#e6d6bd");
  ink.fillStyle = dusk;
  ink.fillRect(left, left, wide, wide);
  return canvas;
}

/** The only thing here that never sits down. */
export function drawFan(ink: CanvasRenderingContext2D, time: number, still: boolean) {
  const fill = brush(ink);
  const [x, y] = [56, 11];
  fill("k", x - 5, 29, 11, 3); fill("M", x - 4, 29, 9, 1); fill("k", x - 1, y + 7, 3, 12); fill("m", x, y + 7, 1, 11);
  const turn = still ? 0.4 : time / 420;
  for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) {
    const far = Math.hypot(i, j);
    if (far > 7.4) continue;
    const blade = ((Math.atan2(j, i) + turn + far * 0.09) / (Math.PI * 2) * 3 % 1 + 1) % 1 < 0.55;
    fill(far > 6.4 ? "e" : far < 1.6 ? "c" : blade ? "#b4cdbf" : "#5d8378", x + i, y + j, 1, 1);
  }
}
