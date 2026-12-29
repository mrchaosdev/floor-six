/** The tools in the shed, eight by eight. Each letter is a colour. */
const COLORS: Record<string, string> = { s: "#dfe4f5", b: "#a8683a", r: "#ff6f61", k: "#7d5a3c", y: "#ffd84d", w: "#ffffff", c: "#8fd8ff", d: "#c99a35", g: "#6fd07a" };
const ART: Record<string, string[]> = {
  cause: [".sssb...", "ssssbb..", "ss..bb..", "s...bb..", "....bb..", "....bb..", "....bb..", "....bb.."],
  small: ["s.....s.", "ss...ss.", ".ss.ss..", "..sss...", "..sss...", ".rr.rr..", "r..r..r.", ".rr.rr.."],
  "test-first": ["...bb...", "..b..b..", ".bbbbbb.", "..yyyy..", "..ywwy..", "..yyyy..", ".bbbbbb.", "........"],
  edge: ["..sss...", ".sccs...", "scwccs..", "scccccs.", ".scccs..", "..sssb..", ".....bb.", "......bb"],
  names: ["....yyy.", "...yykyy", "..yyyyyy", ".yyyryy.", "yyyryy..", ".yyyy...", "..yy....", "........"],
  notes: ["........", ".gggggg.", ".gwwwwg.", ".gggggg.", ".gwwwwg.", ".gggggg.", ".wwwwww.", "........"],
};
/** For skills that came from somewhere else. */
const MORE: string[][] = [
  ["...yy...", "..yyyy..", ".yydyyy.", "yydyyydy", "dyyyyyyd", "........", "........", "........"],
  ["...yy...", "...yy...", "yyyyyyyy", ".yyyyyy.", "..yyyy..", ".yyyyyy.", ".yy..yy.", "........"],
  ["..rr....", ".rrrr.s.", ".rrrrrs.", ".rrrr...", "..rr....", "..bb....", "..bb....", "..bb...."],
];
export const HAT = MORE[0];
const artOf = (id: string) => ART[id] ?? MORE[[...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7) % MORE.length];
export type Dot = { x: number; y: number; color: string };
export const dotsIn = (art: string[]): Dot[] => art.flatMap((row, y) => [...row].flatMap((letter, x) => (COLORS[letter] ? [{ x, y, color: COLORS[letter] }] : [])));
const known = new Map<string, Dot[]>();
export function dotsOf(id: string): Dot[] {
  let dots = known.get(id);
  if (!dots) { dots = dotsIn(artOf(id)); known.set(id, dots); }
  return dots;
}
