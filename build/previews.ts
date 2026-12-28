import { readFileSync } from "node:fs";
import type { ResvgRenderOptions } from "@resvg/resvg-js";
import type { Role } from "../src/team/staff";

/** The picture people see when somebody sends a link. Drawn while the site is built, so the words on it are the words of the page. */
export type Preview = {
  title: string; about: string;
  /** Who does what, for the page of a job. Without it the office is shown. */
  parts?: { who: Role; name: string; row: number; title: string }[];
};
export const WIDTH = 1200;
export const HEIGHT = 630;
const EDGE = 44;
const COLORS = { ink: "#1c3329", wall: "#dbe2c3", floor: "#17352b" };

const safe = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Reads the fonts and the drawings once, and gives back what draws one picture. `root` is the folder of the project. */
export async function painter(root: string) {
  const { Resvg } = await import("@resvg/resvg-js");
  const at = (path: string) => `${root}/${path}`;
  const options: ResvgRenderOptions = { font: { loadSystemFonts: false, fontFiles: [at("build/fonts/Handjet-Bold.ttf"), at("build/fonts/BaiJamjuree-Medium.ttf")], defaultFontFamily: "Bai Jamjuree Medium" } };
  const asData = (path: string) => `data:image/png;base64,${readFileSync(at(path)).toString("base64")}`;
  const office = asData("public/images/preview.png");
  const people = asData("public/images/office/city.png");
  const svg = (inside: string) => new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">${inside}</svg>`, options);

  const FACE = { big: `font-family="Handjet" font-weight="700"`, text: `font-family="Bai Jamjuree Medium"` };
  const known = new Map<string, number>();
  /** How wide a line is at 100 pixels. */
  const wide = (text: string, face: keyof typeof FACE): number => {
    const key = `${face} ${text}`;
    let width = known.get(key);
    if (width === undefined) known.set(key, (width = svg(`<text x="0" y="200" font-size="100" ${FACE[face]}>${safe(text)}</text>`).getBBox()?.width ?? 0));
    return width;
  };
  const fits = (text: string, face: keyof typeof FACE, size: number, room: number) => (wide(text, face) * size) / 100 <= room;
  const wrap = (text: string, face: keyof typeof FACE, size: number, room: number) => {
    const lines = [""];
    for (const word of text.split(" ")) {
      const longer = `${lines.at(-1)} ${word}`.trim();
      if (fits(longer, face, size, room)) lines[lines.length - 1] = longer; else lines.push(word);
    }
    return lines.filter(Boolean);
  };
  /** As many lines as needed and no more, about equally long, so no word is left alone on the last one. */
  const even = (text: string, face: keyof typeof FACE, size: number, room: number) => {
    let best = wrap(text, face, size, room);
    for (let less = room - 20; less > room / 3; less -= 20) {
      const next = wrap(text, face, size, less);
      if (next.length > best.length || !next.every((line) => fits(line, face, size, less))) break;
      best = next;
    }
    return best;
  };
  const write = (lines: string[], x: number, y: number, size: number, step: number, face: keyof typeof FACE, color: string) =>
    lines.map((line, i) => `<text x="${x}" y="${y + i * step}" font-size="${size}" fill="${color}" ${FACE[face]}>${safe(line)}</text>`).join("");

  return ({ title, about, parts }: Preview): Uint8Array => {
    const room = WIDTH - 2 * EDGE;
    const size = [96, 88, 80, 72, 64, 56].find((one) => fits(title, "big", one, room)) ?? 48;
    const lines = even(about, "text", 30, room - 150);
    if (lines.length > 3) throw Error(`Too long for a picture: ${about}`);
    const band = 124 + lines.length * 40 + 14;
    const head = `<rect width="${WIDTH}" height="${band}" fill="${COLORS.wall}"/>${write([title], EDGE, 90, size, 0, "big", COLORS.ink)}${write(lines, EDGE, 142, 30, 40, "text", COLORS.ink)}`
      + `<text x="${WIDTH - EDGE}" y="${142 + (lines.length - 1) * 40}" text-anchor="end" font-size="30" fill="${COLORS.ink}" ${FACE.text}>Floor Six</text><rect y="${band}" width="${WIDTH}" height="6" fill="${COLORS.ink}"/>`;
    const top = band + 6;
    let below = `<svg y="${top}" width="${WIDTH}" height="${HEIGHT - top}" viewBox="0 182 ${WIDTH} ${HEIGHT - top}"><image href="${office}" width="${WIDTH}" height="${HEIGHT}"/></svg>`;
    if (parts) {
      const gap = 20;
      const card = (room - gap * (parts.length - 1)) / parts.length;
      const tall = HEIGHT - top - 2 * 36;
      // One size for all the cards: the biggest that every one of them has room for.
      const words = [60, 54, 48, 44, 40, 36, 32, 28].map((one) => ({ one, cards: parts.map((part) => even(part.title, "big", one, card - 40)) }))
        .find(({ one, cards }) => cards.every((some) => some.length * one <= tall - 165 && some.every((line) => fits(line, "big", one, card - 40))));
      if (!words) throw Error(`Too long for a card: ${title}`);
      below = `<rect y="${top}" width="${WIDTH}" height="${HEIGHT - top}" fill="${COLORS.floor}"/>` + parts.map((part, i) => {
        const x = EDGE + i * (card + gap);
        const y = top + 36;
        return `<rect x="${x}" y="${y}" width="${card}" height="${tall}" fill="#fff"/><rect x="${x}" y="${y}" width="${card}" height="12" fill="#e8892b"/>`
          + `<svg x="${x + 14}" y="${y + 24}" width="80" height="80" viewBox="${24 * 16} ${part.row * 16} 16 16"><image href="${people}" width="432" height="288" image-rendering="optimizeSpeed"/></svg>`
          + write([part.name], x + 102, y + 76, 24, 0, "text", COLORS.ink) + write(words.cards[i], x + 20, y + 124 + words.one * 0.8, words.one, words.one, "big", COLORS.ink);
      }).join("");
    }
    return svg(head + below).render().asPng();
  };
}
