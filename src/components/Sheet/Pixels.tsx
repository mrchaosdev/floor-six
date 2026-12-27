import type { Picture } from "@/team/outputs";

/** Drawn on a grid, like the people. One letter is one square. */
export const PIXELS: Record<Exclude<Picture, "none">, string[]> = {
  bun: ["....######....", "..##oooooo##..", ".#oolooloolo#.", "#ooloolooloo#o", "#oooooooooooo#", "#oooooooooooo#", ".#dddddddddd#.", "..##########.."],
  house: ["......##......", "....##oo##....", "..##oooooo##..", "##oooooooooo##", ".#llllllllll#.", ".#ll##ll##ll#.", ".#ll##ll##ll#.", ".#####ll#####."],
  heart: ["..###....###..", ".#ooo#..#ooo#.", "#olooo##ooooo#", "#oooooooooood#", ".#oooooooood#.", "..##ooooodd#..", "....##od##....", "......##......"],
  star: ["......##......", ".....#oo#.....", "######oo######", ".#oooloooood#.", "...#oooood#...", "..#ooo##ood#..", ".#oo##..##od#.", ".###......###."],
  cup: ["..#.#..#......", "...#.#..#.....", "..#########...", "..#llllll###..", "..#oooooo#.#..", "..#oooooo###..", "..#dddddd#....", "...######....."],
  note: [".....#######..", ".....#ooooo#..", ".....#######..", ".....#.....#..", ".....#.....#..", "..####..####..", ".#ood#.#ood#..", "..###...###..."],
};

export function Pixels({ picture }: { picture: Exclude<Picture, "none"> }) {
  const tone: Record<string, string> = { "#": "#3a2417", o: "#e0893a", l: "#fbe3b4", d: "#b3571f" };
  return (
    <svg viewBox="0 0 14 8" shapeRendering="crispEdges" aria-hidden className="w-full">
      {PIXELS[picture].flatMap((row, y) => [...row].map((c, x) => (tone[c] ? <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={tone[c]} /> : null)))}
    </svg>
  );
}
