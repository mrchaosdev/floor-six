import { deflateSync, Inflate } from "fflate";
import type { Lang } from "./jobs";
import { PICTURES, isColor, type Output } from "./outputs";
import type { Finished } from "./past";
import { placeOf } from "./share";

/** A whole result as a link. It sits behind the #, and browsers never send that part to a server. */
export const MARK = "#result=";
/** Chat apps leave a - or _ at the end out of the link, so it ends in a letter. */
const END = "z";
/** Chat apps cut longer links off. Then a file is the better way. */
export const LONGEST = 8000;
/** More than this no result needs, once unpacked. */
const ROOM = 200_000;

type Packed = [version: 1, lang: Lang, real: 0 | 1, edited: 0 | 1, ask: string, final: Output, parts: [string, Output][]];

export function toCode({ lang, real, edited, ask, final, parts }: Finished): string {
  const packed: Packed = [1, lang, real ? 1 : 0, edited ? 1 : 0, ask, final, parts.map(({ file, output }) => [file, output])];
  let text = "";
  for (const byte of deflateSync(new TextEncoder().encode(JSON.stringify(packed)), { level: 9 })) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") + END;
}
/** Null when it would be too long to send. */
export function toResultLink(job: Finished, at: Pick<Location, "hostname" | "origin" | "pathname"> = location): string | null {
  const link = placeOf(at) + MARK + toCode(job);
  return link.length > LONGEST ? null : link;
}

/** Stops as soon as it gets too big, so a small link cannot fill the memory. */
function unpack(code: string): string {
  const bytes = Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const got: Uint8Array[] = [];
  let size = 0;
  let ended = false;
  const box = new Inflate((some, last) => { size += some.length; got.push(some); ended = last; });
  for (let at = 0; at < bytes.length; at += 512) {
    box.push(bytes.subarray(at, at + 512), at + 512 >= bytes.length);
    if (size > ROOM) throw new RangeError("too big");
  }
  if (!ended) throw new TypeError("cut off");
  const all = new Uint8Array(size);
  let at = 0;
  for (const some of got) { all.set(some, at); at += some.length; }
  return new TextDecoder("utf-8", { fatal: true }).decode(all);
}

const no = (): never => { throw new TypeError("not a result"); };
/** Signs that turn text around, hide it or are half of a pair have no place in what a stranger sends. */
const HIDDEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\uffff]|[\udb40][\udc00-\udfff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
const text = (value: unknown, most = 4000) => (typeof value === "string" ? value.slice(0, most).replace(HIDDEN, "") : no());
const list = <T>(value: unknown, most: number, read: (one: unknown) => T): T[] => (Array.isArray(value) && value.length <= most ? value.map(read) : no());
const number = (value: unknown, most = 1e12) => (typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= most ? value : no());

/** For a file with kept jobs, which a stranger may have written as well. */
export { output as readOutput, text as readText };

/** Every field is read by itself. Whatever else is in there is left behind. */
function output(value: unknown): Output {
  if (!value || typeof value !== "object") return no();
  const it = value as Record<string, unknown>;
  const title = () => text(it.title, 300);
  switch (it.type) {
    case "text": return { type: "text", title: title(), body: text(it.body, 20_000) };
    case "table": {
      const columns = list(it.columns, 12, (one) => text(one, 200));
      if (!columns.length) return no();
      return { type: "table", title: title(), columns, rows: list(it.rows, 400, (row) => { const cells = list(row, 12, (one) => text(one, 1000)); return cells.length === columns.length ? cells : no(); }), note: text(it.note) };
    }
    case "poster": return { type: "poster", headline: text(it.headline, 200), lines: list(it.lines, 20, (one) => text(one, 300)), picture: PICTURES.find((one) => one === it.picture) ?? "none", background: isColor(it.background) ? it.background : "#f2b33d" };
    case "chart": {
      const labels = list(it.labels, 60, (one) => text(one, 100));
      return { type: "chart", title: title(), labels, series: list(it.series, 8, (one) => { const { name, values } = (one ?? {}) as Record<string, unknown>; return { name: text(name, 100), values: list(values, 60, (n) => number(n)) }; }), note: text(it.note) };
    }
    case "page": return { type: "page", title: title(), intro: text(it.intro), items: list(it.items, 60, (one) => { const { name, price } = (one ?? {}) as Record<string, unknown>; return { name: text(name, 200), price: number(price) }; }), button: text(it.button, 100), color: isColor(it.color) ? it.color : "#f2b33d" };
    case "floor": return { type: "floor", title: title(), desks: Math.max(0, Math.round(number(it.desks, 1000))), rooms: list(it.rooms, 40, (one) => text(one, 100)) };
    case "final": return { type: "final", title: title(), summary: text(it.summary, 20_000), review: list(it.review, 40, (one) => text(one, 1000)) };
    default: return no();
  }
}

/** Null when the address holds no result, "broken" when it holds one that cannot be read. Anyone can write a link, so nothing in it is trusted. */
export function fromResultHash(hash: string, now = Date.now()): Finished | "broken" | null {
  if (!hash.startsWith(MARK)) return null;
  try {
    const code = hash.slice(MARK.length);
    if (!code.endsWith(END) || code.length > LONGEST * 2) return "broken";
    const packed: unknown = JSON.parse(unpack(code.slice(0, -1)));
    if (!Array.isArray(packed) || packed[0] !== 1 || (packed[1] !== "vi" && packed[1] !== "en")) return "broken";
    const [, lang, real, edited, ask, final, parts] = packed as Packed;
    const read: Finished = {
      ask: text(ask, 600).trim(), lang, real: real === 1, at: now, final: output(final), prompt: "", steps: [], ...(edited === 1 ? { edited: true } : {}),
      parts: list(parts, 12, (one) => (Array.isArray(one) ? { file: text(one[0], 100).replace(/[\\/:*?"<>|\n]/g, "-").trim() || no(), output: output(one[1]) } : no())),
    };
    return read.ask && read.final.type === "final" && read.parts.every(({ output: it }) => it.type !== "final") && new Set(read.parts.map(({ file }) => file)).size === read.parts.length ? read : "broken";
  } catch { return "broken"; }
}
