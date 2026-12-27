export type Piece = { text: string; color?: string; bold?: boolean };
const COLORS = ["#8a95c8", "#ff938b", "#7fd08a", "#f5c93b", "#8fb8ff", "#d79bff", "#7fdcc9", "#dfe5ff"];

/** The colours a program prints with, for one line. Everything else a terminal understands is left out. */
export function piecesOf(line: string): Piece[] {
  const pieces: Piece[] = [];
  let color: string | undefined, bold = false, at = 0;
  const add = (text: string) => { if (text) pieces.push({ text, color, bold }); };
  for (const code of line.matchAll(/\x1b(?:\[([0-9;?]*)([A-Za-z])|\][^\x07\x1b]*(?:\x07|\x1b\\)|.)/g)) {
    add(line.slice(at, code.index));
    at = code.index + code[0].length;
    if (code[2] !== "m") continue;
    const numbers = (code[1] || "0").split(";").map(Number);
    for (let i = 0; i < numbers.length; i++) {
      const n = numbers[i];
      if (n === 0) { color = undefined; bold = false; }
      else if (n === 1) bold = true;
      else if (n === 22) bold = false;
      else if (n === 39) color = undefined;
      else if ((n >= 30 && n <= 37) || (n >= 90 && n <= 97)) color = COLORS[n % 10];
      else if (n === 38 || n === 48) { if (numbers[i + 1] === 2) { if (n === 38) color = `rgb(${numbers.slice(i + 2, i + 5).join(" ")})`; i += 4; } else { if (n === 38 && numbers[i + 2] < 16) color = COLORS[numbers[i + 2] % 8]; i += 2; } }
    }
  }
  add(line.slice(at));
  return pieces;
}
