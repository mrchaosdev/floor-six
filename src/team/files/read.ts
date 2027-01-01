import { strFromU8, unzip, type Unzipped } from "fflate";

/** Bytes of one file that are looked at, letters of it that are kept, and bytes they may take on their way. Three of them have to fit into one request. */
export const FILE = { bytes: 20_000_000, kept: 30_000, sent: 45_000, pages: 200, unpacked: 20_000_000, seconds: 20 };
/** Of a PDF the pages, of a workbook the sheets. */
export type FileText = { text: string; count?: number; /** There is more in it than what was kept. */ cut: boolean };
export type Why = "big" | "kind" | "old" | "picture" | "locked" | "broken" | "empty" | "slow";
/** A file nobody can read, and why. */
export class BadFile extends Error {
  readonly why: Why;
  constructor(why: Why) { super(why); this.why = why; }
}

/** Collects text until there is enough. `add` says whether to go on. */
function collect() {
  let text = "";
  let cut = false;
  return {
    add(more: string) { if (text.length + more.length > FILE.kept) { text += more.slice(0, FILE.kept - text.length); cut = true; } else text += more; return !cut; },
    done(count?: number, more = false): FileText {
      // Half a letter at the cut would become a question mark on its way.
      let tidy = text.replace(/[\ud800-\udbff]$/, "").replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (!tidy) throw new BadFile("empty");
      for (let size; (size = new TextEncoder().encode(JSON.stringify(tidy)).length) > FILE.sent; cut = true) tidy = tidy.slice(0, Math.floor((tidy.length * FILE.sent) / size) - 1).replace(/[\ud800-\udbff]$/, "");
      return { text: tidy, count, cut: cut || more };
    },
  };
}

const plain = (text: string) => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|amp|quot|apos));/gi, (_, hex: string, ten: string, name: string) => {
  if (name) return { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }[name.toLowerCase()]!;
  const code = hex ? parseInt(hex, 16) : Number(ten);
  return code <= 0x10ffff ? String.fromCodePoint(code) : "";
});

/** Only the parts that hold words. What they say about their own size is not believed blindly: together they may not pass the limit. */
function open(data: Uint8Array, wanted: RegExp): Promise<Unzipped> {
  let size = 0;
  return new Promise((go, fail) => {
    unzip(data, { filter: ({ name, originalSize }) => wanted.test(name) && (size += originalSize) <= FILE.unpacked }, (error, files) => {
      if (error) fail(new BadFile("broken")); else if (size > FILE.unpacked) fail(new BadFile("big")); else go(files);
    });
  });
}

type Tag = { name: string; close: boolean; self: boolean; tag: string; /** What stands between this tag and the next one. */ text: string };
/** One tag after the other, each looked at once, so a file made to be slow is not. */
function* tags(data: Uint8Array | undefined): Generator<Tag> {
  const xml = data ? strFromU8(data) : "";
  for (let at = xml.indexOf("<"); at >= 0;) {
    const end = xml.indexOf(">", at);
    if (end < 0) return;
    const next = xml.indexOf("<", end);
    const tag = xml.slice(at + 1, end);
    const close = tag.startsWith("/");
    yield { name: /^\/?([\w:]{0,40})/.exec(tag)![1], close, self: tag.endsWith("/"), tag, text: xml.slice(end + 1, next < 0 ? undefined : next) };
    at = next;
  }
}
const attribute = ({ tag }: Tag, name: string) => { const start = tag.indexOf(` ${name}="`); return start < 0 ? "" : plain(tag.slice(start + name.length + 3, tag.indexOf('"', start + name.length + 3))); };

/** Word: every paragraph on a line, the cells of a table with a bar between them. */
export async function readDocx(data: Uint8Array): Promise<FileText> {
  const body = (await open(data, /^word\/document\.xml$/))["word/document.xml"];
  if (!body) throw new BadFile("broken");
  const out = collect();
  let cells = 0;
  // Deleted words are in w:delText and stay out.
  for (const { name, close, self, text } of tags(body)) {
    let more = "";
    if (name === "w:t") more = close || self ? "" : plain(text);
    else if (name === "w:tab") more = "\t";
    else if (name === "w:br" || name === "w:cr") more = "\n";
    else if (name === "w:p" && (close || self)) more = cells ? " " : "\n";
    else if (name === "w:tc") { if (close) { cells--; more = " | "; } else cells++; }
    else if (name === "w:tr" && close) more = "\n";
    if (more && !out.add(more)) break;
  }
  return out.done();
}

/** Days since the end of 1899, as Excel counts them. */
const day = (serial: number) => { const at = new Date(Math.round((serial - 25_569) * 86_400) * 1000).toISOString(); return serial % 1 ? (serial < 1 ? at.slice(11, 16) : at.slice(0, 16).replace("T", " ")) : at.slice(0, 10); };
const column = (place: string) => [...place.slice(0, 3)].reduce((sum, letter) => (/[A-Z]/.test(letter) ? sum * 26 + letter.charCodeAt(0) - 64 : sum), 0);

/** Excel: every sheet with its name, a row on a line. What a formula came to, not the formula. */
export async function readXlsx(data: Uint8Array): Promise<FileText> {
  const files = await open(data, /^xl\/(?:workbook|sharedStrings|styles)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/);
  if (!files["xl/workbook.xml"]) throw new BadFile("broken");
  const sheets: { name: string; id: string }[] = [];
  // In a workbook from an old Mac the days count from 1904.
  let from = 0;
  for (const tag of tags(files["xl/workbook.xml"])) {
    if (tag.name === "sheet") sheets.push({ name: attribute(tag, "name"), id: attribute(tag, "r:id") });
    else if (tag.name === "workbookPr" && /^(1|true)$/.test(attribute(tag, "date1904"))) from = 1462;
  }
  const targets = new Map<string, string>();
  for (const tag of tags(files["xl/_rels/workbook.xml.rels"])) if (tag.name === "Relationship") targets.set(attribute(tag, "Id"), attribute(tag, "Target").replace(/^\/?(?:xl\/)?/, "xl/"));
  const shared: string[] = [];
  // Hints on how to read Japanese are not part of the word.
  let hint = false;
  for (const { name, close, self, text } of tags(files["xl/sharedStrings.xml"])) {
    if (name === "si" && !close) shared.push("");
    else if (name === "rPh") hint = !close;
    else if (name === "t" && !close && !self && !hint && shared.length) shared[shared.length - 1] += plain(text);
  }
  const dates = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
  const formats: number[] = [];
  let inCells = false;
  for (const tag of tags(files["xl/styles.xml"])) {
    if (tag.name === "numFmt" && /[dmyhs]/i.test(attribute(tag, "formatCode").slice(0, 200).replace(/"[^"]*"|\\.|\[[^\]]*\]/g, ""))) dates.add(Number(attribute(tag, "numFmtId")));
    else if (tag.name === "cellXfs") inCells = !tag.close;
    else if (tag.name === "xf" && !tag.close && inCells) formats.push(Number(attribute(tag, "numFmtId")));
  }
  const out = collect();
  let some = false;
  read: for (const { name: sheet, id } of sheets) {
    let named = false, row: string[] = [], cell: { kind: string; isDate: boolean } | null = null, value = "", words = "";
    for (const tag of tags(files[targets.get(id) ?? ""])) {
      const { name, close, self, text } = tag;
      if (name === "row" && !close) row = [];
      else if (name === "c" && !close) {
        // An empty cell is often left out. Its place still counts, within reason.
        const place = column(attribute(tag, "r"));
        while (place && row.length < Math.min(place - 1, 60)) row.push("");
        cell = { kind: attribute(tag, "t"), isDate: dates.has(formats[Number(attribute(tag, "s"))]) };
        value = words = "";
        if (self) { row.push(""); cell = null; }
      } else if (name === "v" && !close && !self) value = plain(text);
      else if (name === "t" && !close && !self) words += plain(text);
      else if (name === "c" && cell) {
        const number = Number(value), { kind, isDate } = cell;
        const said = kind === "s" ? shared[number] ?? "" : kind === "inlineStr" ? words : kind === "b" ? (value === "1" ? "TRUE" : "FALSE")
          : !kind && value && isDate && number >= 0 && number < 2_958_466 ? day(number + from) : value;
        row.push(said.replace(/\s+/g, " "));
        cell = null;
      } else if (name === "row" && row.some(Boolean)) {
        some = true;
        if (!out.add(`${named ? "" : `\n[${sheet}]\n`}${row.join(" | ")}\n`)) break read;
        named = true;
        row = [];
      }
    }
  }
  if (!some) throw new BadFile("empty");
  return out.done(sheets.length);
}

/** PDF: the words page by page. The library is large, and is fetched when the first PDF comes. */
async function readPdf(data: Uint8Array): Promise<FileText> {
  const [{ getDocument, GlobalWorkerOptions }, { default: worker }] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  GlobalWorkerOptions.workerSrc = worker;
  // It works beside the page, so a hard file never holds the page up. Nothing in a file is run or fetched.
  const work = getDocument({ data, useWorkerFetch: false, disableFontFace: true, enableXfa: false, stopAtErrors: false, verbosity: 0 });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new BadFile("slow")), FILE.seconds * 1000); });
  try {
    return await Promise.race([late, (async () => {
      const pdf = await work.promise;
      const out = collect();
      let n = 0;
      while (n < Math.min(pdf.numPages, FILE.pages)) {
        const { items } = await (await pdf.getPage(++n)).getTextContent();
        const page = items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join("");
        if (page.trim() && !out.add(`${page.normalize("NFC")}\n\n`)) break;
      }
      return out.done(pdf.numPages, n < pdf.numPages);
    })()]);
  } catch (error) {
    if (error instanceof BadFile) throw error;
    throw new BadFile((error as Error).name === "PasswordException" ? "locked" : "broken");
  } finally {
    clearTimeout(timer);
    void work.destroy();
  }
}

function readPlain(data: Uint8Array, more: boolean): FileText {
  const wide = data[0] === 0xff && data[1] === 0xfe ? "utf-16le" : data[0] === 0xfe && data[1] === 0xff ? "utf-16be" : null;
  const text = new TextDecoder(wide ?? "utf-8").decode(data);
  // Words do not have this in them. It is a program, a sound or something like it.
  if (text.includes("\0")) throw new BadFile("kind");
  const out = collect();
  out.add(text.replace(/\r\n?/g, "\n"));
  return out.done(undefined, more);
}

const begins = (data: Uint8Array, ...bytes: number[]) => bytes.every((one, i) => data[i] === one);
/** Reads the words of a file on this computer. What it is, is seen by how it begins; its name only tells Word from Excel. */
export async function readFile(file: Blob & { name: string }): Promise<FileText> {
  if (file.size > FILE.bytes) throw new BadFile("big");
  if (!file.size) throw new BadFile("empty");
  const start = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const all = async () => new Uint8Array(await file.arrayBuffer());
  if (strFromU8(start, true).includes("%PDF-")) return readPdf(await all());
  if (begins(start, 0x50, 0x4b)) {
    if (/\.xls[xm]$/i.test(file.name)) return readXlsx(await all());
    if (/\.doc[xm]$/i.test(file.name)) return readDocx(await all());
    throw new BadFile("kind");
  }
  // Word and Excel before 2007, and new ones behind a password.
  if (begins(start, 0xd0, 0xcf, 0x11, 0xe0)) throw new BadFile(/x$|m$/i.test(file.name) ? "locked" : "old");
  if (/^image\//.test(file.type) || begins(start, 0x89, 0x50, 0x4e, 0x47) || begins(start, 0xff, 0xd8, 0xff)) throw new BadFile("picture");
  const most = FILE.kept * 4;
  return readPlain(new Uint8Array(await file.slice(0, most).arrayBuffer()), file.size > most);
}
