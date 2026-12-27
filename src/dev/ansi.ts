/** How letters look from some place on. A look goes on over the end of a line until the program ends it. */
export type Look = { color?: string; back?: string; bold?: boolean; faint?: boolean; under?: boolean };
export type Piece = Look & { text: string };
const COLORS = ["#8a95c8", "#ff938b", "#7fd08a", "#f5c93b", "#8fb8ff", "#d79bff", "#7fdcc9", "#dfe5ff"];
const BACKS = ["#1b2145", "#6b2733", "#1f5238", "#5f4c12", "#27407f", "#53307a", "#1d5a55", "#54609c"];
const STEPS = [0, 95, 135, 175, 215, 255];
/** One of the 256 colours. */
const numbered = (n: number, small: string[]) => (n < 16 ? small[n % 8] : n < 232 ? `rgb(${STEPS[Math.floor((n - 16) / 36)]} ${STEPS[Math.floor((n - 16) / 6) % 6]} ${STEPS[(n - 16) % 6]})` : `rgb(${Array(3).fill(8 + (n - 232) * 10).join(" ")})`);
const CODES = /\x1b(?:\[([0-9;:?]*)([A-Za-z])|\][^\x07\x1b]*(?:\x07|\x1b\\)|.)/g;
export const plain = (text: string) => text.replace(CODES, "");

/** The colours a program prints with, for one line, and the look it ends with. Everything else a terminal understands is left out. */
export function readLine(line: string, start: Look = {}): { pieces: Piece[]; end: Look } {
  const pieces: Piece[] = [];
  let look = start, at = 0;
  const add = (text: string) => { if (text) pieces.push({ ...look, text }); };
  for (const code of line.matchAll(CODES)) {
    add(line.slice(at, code.index));
    at = code.index + code[0].length;
    if (code[2] !== "m") continue;
    const numbers = (code[1] || "0").split(/[;:]/).map(Number);
    look = { ...look };
    for (let i = 0; i < numbers.length; i++) {
      const n = numbers[i];
      if (n === 0) look = {};
      else if (n === 1) look.bold = true;
      else if (n === 2) look.faint = true;
      else if (n === 4) look.under = true;
      else if (n === 22) look.bold = look.faint = false;
      else if (n === 24) look.under = false;
      else if (n === 39) look.color = undefined;
      else if (n === 49) look.back = undefined;
      else if ((n >= 30 && n <= 37) || (n >= 90 && n <= 97)) look.color = COLORS[n % 10];
      else if ((n >= 40 && n <= 47) || (n >= 100 && n <= 107)) look.back = BACKS[n % 10];
      else if (n === 38 || n === 48) {
        const full = numbers[i + 1] === 2;
        const color = full ? `rgb(${numbers.slice(i + 2, i + 5).join(" ")})` : numbered(numbers[i + 2] ?? 7, n === 38 ? COLORS : BACKS);
        if (n === 38) look.color = color; else look.back = color;
        i += full ? 4 : 2;
      }
    }
  }
  add(line.slice(at));
  return { pieces, end: look };
}

/** What looks like bad news in the output of a program. */
const BAD = /\b(?:errors?|failed|failure|failing|fatal|panicked|exception|traceback|not ok)\b|\bfail\b(?!\s+0\b)|[✖✕×]|AssertionError|\bERR!/i;
const FINE = /\b(?:0 (?:errors?|failed|failures?|failing)|no errors?)\b/i;

/** Output cut into lines. More of the same output only reads what is new, so that 100,000 lines keep moving. */
export class Lines {
  lines: string[] = [""];
  /** The look a line starts with, for lines that do not start plain. */
  private starts = new Map<number, Look>();
  bad: number[] = [];
  long = 0;
  private seen = 0;
  private look: Look = {};
  /** The start of the last line that was not finished yet. */
  private open = { text: "", look: {} as Look };

  add(text: string) {
    this.seen += text.length;
    const parts = (this.open.text + text).split("\n");
    this.lines.pop();
    if (this.bad.at(-1) === this.lines.length) this.bad.pop();
    this.look = this.open.look;
    parts.forEach((part, n) => {
      const last = n === parts.length - 1;
      if (last) this.open = { text: part, look: this.look };
      // A line that was written over shows what was written last.
      const line = part.replace(/\r+$/, "").replace(/^.*\r/, "");
      const at = this.lines.length;
      if (Object.keys(this.look).length) this.starts.set(at, this.look); else this.starts.delete(at);
      if (part.includes("\x1b")) this.look = readLine(part, this.look).end;
      this.lines.push(line);
      if (line.length > this.long) this.long = line.length;
      if (BAD.test(line) && !FINE.test(line)) this.bad.push(at);
    });
    return this;
  }
  /** Goes on where it stopped when `text` is what it had and more. */
  static of(text: string, old: Lines | null, before: string) {
    return old && old.seen === before.length && text.length >= before.length && text.startsWith(before) ? old.add(text.slice(before.length)) : new Lines().add(text);
  }
  pieces(n: number) { return readLine(this.lines[n] ?? "", this.starts.get(n)).pieces; }
  /** The last line is empty when the output ends as it should. */
  get count() { return this.lines.length - (this.lines.at(-1) === "" ? 1 : 0); }
}
