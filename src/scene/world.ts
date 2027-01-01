import { STAFF, type Role } from "../team/staff";

/** Both sheets were drawn by Kenney, kenney.nl, and are CC0. */
export const SHEETS = { city: `${import.meta.env.BASE_URL}images/office/city.png`, rooms: `${import.meta.env.BASE_URL}images/office/rooms.png` };
export type Sheets = { city: HTMLImageElement; rooms: HTMLImageElement };

export const T = 16;
export const W = 18;
export const H = 9;
/** Bare floor and wall around the room, for windows wider than it is. */
export const EDGE = 14;

export type Spot = { x: number; y: number; face?: "up" | "down" | "left" | "right" };
const at = (x: number, y: number, face?: Spot["face"]): Spot => ({ x, y, face });

export const DOOR = at(8.5, 7, "down");
export const COFFEE = [at(11, 2, "up"), at(12, 2, "up"), at(13, 2, "up")];
/** Desks are two tiles wide; people sit below them, facing the screen. The last two are only there when you added somebody, on either side of the door. */
const DESKS: Record<Role, [number, number]> = { gather: [1, 2], analyse: [4, 2], make1: [1, 5], make2: [4, 5], review: [12, 5], lead: [15, 2], own1: [7, 6], own2: [10, 6] };
export const seat = (role: Role) => at(DESKS[role][0] + 0.5, DESKS[role][1] + 1, "up");
/** Where to stand when others got to the checker first. */
export const line = (place: number) => at(14 + Math.min(2, place), 6, "left");
export const MEETING: Record<Role, Spot> = {
  lead: at(9, 2, "down"), gather: at(7.6, 2, "down"), analyse: at(10.4, 2, "down"),
  make1: at(7.6, 5, "up"), make2: at(9, 5, "up"), review: at(10.4, 5, "up"),
  own1: at(7, 3.5, "right"), own2: at(11, 3.5, "left"),
};

const blocked = new Set<string>();
const block = (x: number, y: number) => blocked.add(`${x},${y}`);
for (let x = 8; x <= 10; x++) for (const y of [3, 4]) block(x, y);

/** The desks of everybody who works here today. */
export const deskList = () => STAFF.map(({ id }): [Role, [number, number]] => [id, DESKS[id]]);
export const open = (x: number, y: number) => y >= 2 && y <= 7 && x >= 0 && x < W && !blocked.has(`${x},${y}`) && !deskList().some(([, [left, top]]) => y === top && (x === left || x === left + 1));

/** Shortest way round the furniture. */
export function route(from: Spot, to: Spot): Spot[] {
  const start = [Math.round(from.x), Math.round(from.y)];
  const goal = [Math.round(to.x), Math.round(to.y)];
  const key = (x: number, y: number) => y * W + x;
  const came = new Map<number, number>([[key(start[0], start[1]), -1]]);
  const queue = [start];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    if (x === goal[0] && y === goal[1]) {
      const path: Spot[] = [];
      for (let k = key(x, y); k !== -1; k = came.get(k)!) path.unshift({ x: k % W, y: Math.floor(k / W) });
      return [...path.slice(1, -1), to];
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, ny] = [x + dx, y + dy];
      if (came.has(key(nx, ny)) || !(open(nx, ny) || (nx === goal[0] && ny === goal[1]))) continue;
      came.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return [to];
}

type Draw = (sheet: keyof Sheets, tx: number, ty: number, x: number, y: number) => void;
export const pen = (ink: CanvasRenderingContext2D, sheets: Sheets): Draw => (sheet, tx, ty, x, y) => {
  const step = sheet === "city" ? T : T + 1;
  ink.drawImage(sheets[sheet], tx * step, ty * step, T, T, Math.round(x * T), Math.round(y * T), T, T);
};
