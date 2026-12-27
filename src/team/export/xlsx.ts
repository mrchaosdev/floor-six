import { strToU8, zipSync } from "fflate";
import { takeaway } from "@/content/takeaway";
import type { Lang } from "../jobs";
import type { Output } from "../outputs";
import type { Finished } from "../past";
import { about, CORE, HEAD, links, OFFICE, originOf, PACKAGE, titleOf, xml } from "./xml";

const S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
type Sign = "" | "%" | "đ" | "$" | "€" | "£";
type Grid = { name: string; title: string; columns: string[]; rows: string[][]; note: string };

/** What a cell counts, written the way that language writes it. Null when it is not only a number, so a phone number stays as it was typed. */
export function numberIn(cell: string, lang: Lang): { value: number; sign: Sign } | null {
  const hit = /^([$€£])?(\d[\d.,]*)(?: ?(đ|%|triệu|tỷ))?$/.exec(cell.trim());
  if (!hit) return null;
  const [group, comma] = lang === "vi" ? [".", ","] : [",", "."];
  const [whole, rest = "", ...more] = hit[2].split(comma);
  if (more.length || /^0\d/.test(whole) || !(/^\d+$/.test(whole) || new RegExp(`^\\d{1,3}(?:\\${group}\\d{3})+$`).test(whole)) || !/^\d*$/.test(rest) || hit[2].endsWith(comma)) return null;
  const value = Number(`${whole.replaceAll(group, "")}.${rest || 0}`);
  if (!Number.isSafeInteger(Math.round(value))) return null;
  const by = { triệu: 1e6, tỷ: 1e9, "%": 0.01 }[hit[3] as string] ?? 1;
  return { value: Number((value * by).toPrecision(15)), sign: (hit[1] ?? (hit[3] === "%" ? "%" : hit[3] ? "đ" : "")) as Sign };
}
const format = (sign: Sign, whole: boolean) => (sign === "đ" ? '#,##0 "đ"' : sign === "%" ? (whole ? "0%" : "0.0%") : sign ? `"${sign}"#,##0${whole ? "" : ".00"}` : whole ? "#,##0" : "#,##0.0#");
export const letter = (x: number): string => (x < 26 ? "" : letter(Math.floor(x / 26) - 1)) + String.fromCharCode(65 + (x % 26));

function gridOf(file: string, it: Output): Grid | null {
  const name = file.replace(/\.\w+$/, "");
  if (it.type === "table") return it.columns.length ? { name, title: it.title, columns: it.columns, rows: it.rows, note: it.note } : null;
  if (it.type === "chart") return { name, title: it.title, columns: ["", ...it.series.map((one) => one.name)], rows: it.labels.map((label, i) => [label, ...it.series.map(({ values }) => String(values[i] ?? ""))]), note: it.note };
  return null;
}

/** Every look a cell can have gets a number the first time it is used. */
function wardrobe() {
  const formats: string[] = [];
  const looks = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const use = (font: number, fill: number, border: number, format = "", quote = false) => {
    if (format && !formats.includes(format)) formats.push(format);
    const look = `<xf numFmtId="${format ? 164 + formats.indexOf(format) : 0}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"${format ? ' applyNumberFormat="1"' : ""}${quote ? ' quotePrefix="1"' : ""} applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`;
    return looks.includes(look) ? looks.indexOf(look) : looks.push(look) - 1;
  };
  const font = (more: string, size = 11) => `<font>${more}<sz val="${size}"/><name val="Calibri"/><family val="2"/></font>`;
  const fill = (color: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`;
  const side = (name: string) => `<${name} style="thin"><color rgb="FF8A8F85"/></${name}>`;
  const write = () => `${HEAD}<styleSheet xmlns="${S}">${formats.length ? `<numFmts count="${formats.length}">${formats.map((one, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(one)}"/>`).join("")}</numFmts>` : ""}<fonts count="3">${font("")}${font("<b/>")}${font("<b/>", 16)}</fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("FFE7A3")}${fill("CFE6FF")}${fill("E7ECE4")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${["left", "right", "top", "bottom"].map(side).join("")}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${looks.length}">${looks.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return { use, write };
}
type Wardrobe = ReturnType<typeof wardrobe>;

/** A cell holds this many signs, and reads “_x0041_” as an A unless the line before it is written that way too. */
const fits = (text: string) => text.slice(0, 32_000).replace(/_(?=x[0-9a-f]{4}_)/gi, "_x005F_");
/** Whatever somebody typed goes in as text, never as something to work out. */
const words = (at: string, text: string, look: number) => (text ? `<c r="${at}" s="${look}" t="inlineStr"><is><t xml:space="preserve">${xml(fits(text))}</t></is></c>` : `<c r="${at}" s="${look}"/>`);
const page = (cols: number[], rows: string, more = "", view = "") => `${HEAD}<worksheet xmlns="${S}"><sheetViews><sheetView workbookViewId="0"${view ? `>${view}</sheetView>` : "/>"}</sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("")}</cols><sheetData>${rows}</sheetData>${more}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait"/></worksheet>`;
/** Excel refuses a row that is higher than 409. */
const high = (one: number, lines: number) => Math.min(409, one * Math.max(1, Math.ceil(lines)));
const tall = (text: string, width: number) => high(15.5, text.length / (width * 0.95));

const FIRST = 5;
/** One table: its title, where it comes from, the header, the lines. A total is a sum, so it follows when you change a line. */
function sheet({ title, columns, rows, note }: Grid, job: Finished, { use }: Wardrobe): string {
  const read = rows.map((row) => row.map((cell) => numberIn(cell, job.lang)));
  const isTotal = /^(?:Tổng(?! quan| kết| hợp)|Total)(?: [^\s?,]+){0,3}$/.test(rows.at(-1)?.[0] ?? "") && rows.length > 2;
  const end = isTotal ? rows.length - 1 : rows.length;
  const range = (x: number) => `${letter(x)}${FIRST}:${letter(x)}${FIRST + end - 1}`;
  const above = (x: number) => read.slice(0, end).map((row) => row[x]?.value ?? 0);
  const near = (a: number, b: number) => Math.abs(a - b) < 0.06 * Math.max(1, end / 4) || Math.abs(a - b) < Math.abs(b) * 1e-9;
  const whole = columns.map((_, x) => read.every((row) => !row[x] || Number.isInteger(row[x]!.sign === "%" ? Math.round(row[x]!.value * 1e6) / 1e4 : row[x]!.value)));
  const adds = (x: number) => { const all = read.at(-1)?.[x]; return all && all.sign !== "%" ? near(above(x).reduce((sum, one) => sum + one, 0), all.value) : Boolean(all) && Math.abs(above(x).reduce((sum, one) => sum + one, 0) - all!.value) < 0.001; };
  const formula = (x: number): [string, number | string] | null => {
    const all = read.at(-1)?.[x];
    if (!isTotal || !x) return null;
    // Nothing to add up yet. It starts to count with the first number you type.
    if (rows.at(-1)![x] === "…") return [`IF(COUNT(${range(x)})=0,"…",SUM(${range(x)}))`, "…"];
    if (!all || !read.slice(0, end).some((row) => row[x])) return null;
    if (adds(x)) return [`SUM(${range(x)})`, all.value];
    // Marks times their weight, as on the sheet that compares two things.
    const weight = columns.findIndex((_, i) => i > 0 && i < x && read.at(-1)![i]?.value === 100 && adds(i));
    const product = weight > 0 ? above(x).reduce((sum, one, i) => sum + (one * above(weight)[i]) / 10, 0) : NaN;
    return near(product, all.value) ? [`SUMPRODUCT(${range(weight)},${range(x)})/10`, all.value] : null;
  };
  const cell = (text: string, x: number, y: number) => {
    const at = `${letter(x)}${FIRST + y}`;
    const last = isTotal && y === rows.length - 1;
    const [font, fill] = last ? [1, 4] : [0, 0];
    const number = read[y][x];
    const like = number ?? read.map((row) => row[x]).find(Boolean);
    const sum = last ? formula(x) : null;
    if (sum) return typeof sum[1] === "number" ? `<c r="${at}" s="${use(font, fill, 1, format(like!.sign, whole[x]))}"><f>${xml(sum[0])}</f><v>${sum[1]}</v></c>` : `<c r="${at}" s="${use(font, fill, 1, like ? format(like.sign, whole[x]) : "#,##0.##")}" t="str"><f>${xml(sum[0])}</f><v>${sum[1]}</v></c>`;
    if (number) return `<c r="${at}" s="${use(font, fill, 1, format(number.sign, whole[x]))}"><v>${number.value}</v></c>`;
    return words(at, text, use(font, fill, 1, "", /^[=+\-@]/.test(text)));
  };
  const width = columns.map((name, x) => Math.min(46, Math.max(9, ...[name, ...rows.map((row) => row[x] ?? "")].map((text) => text.length * 1.1 + 2))));
  const across = width.reduce((sum, one) => sum + one, 0);
  const origin = originOf(job);
  const last = letter(columns.length - 1);
  const under = FIRST + rows.length + 1;
  const lines = [
    `<row r="1" ht="${high(22, title.length / (across * 0.62))}" customHeight="1">${words("A1", title, use(2, 0, 0))}</row>`,
    `<row r="2" ht="${tall(origin, across)}" customHeight="1">${words("A2", origin, use(1, job.real ? 3 : 2, 0))}</row>`,
    `<row r="4">${columns.map((name, x) => words(`${letter(x)}4`, name, use(1, 4, 1))).join("")}</row>`,
    ...rows.map((row, y) => `<row r="${FIRST + y}">${columns.map((_, x) => cell(String(row[x] ?? ""), x, y)).join("")}</row>`),
    ...(note ? [`<row r="${under}" ht="${tall(note, across)}" customHeight="1">${words(`A${under}`, note, use(0, 0, 0))}</row>`] : []),
  ].join("");
  const merged = columns.length > 1 ? [`A1:${last}1`, `A2:${last}2`, ...(note ? [`A${under}:${last}${under}`] : [])] : [];
  return page(width, lines, merged.length ? `<mergeCells count="${merged.length}">${merged.map((one) => `<mergeCell ref="${one}"/>`).join("")}</mergeCells>` : "", `<pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>`);
}
/** The first sheet: what came out of it, and what is left for you to check. */
function front(job: Finished, { use }: Wardrobe): string {
  const { final } = job;
  const plain = use(0, 0, 0);
  const lines: [string, number][] = [[titleOf(job), use(2, 0, 0)], [originOf(job), use(1, job.real ? 3 : 2, 0)], ...(final.type === "final" ? [...final.summary.split(/\n+/).map((one): [string, number] => [one, plain]), ...(final.review.length ? [[takeaway(job.lang).check, use(1, 4, 0)] as [string, number], ...final.review.map((one): [string, number] => [`☐ ${one}`, plain])] : [])] : [])];
  return page([90], lines.map(([text, look], i) => `<row r="${i + 1}" ht="${i ? Math.min(409, tall(text, 90) + 3) : high(22, text.length / 56)}" customHeight="1">${words(`A${i + 1}`, text, look)}</row>`).join(""));
}

/** The tables of a result as a spreadsheet, one on each sheet. */
export function toXlsx(job: Finished): Uint8Array {
  const clothes = wardrobe();
  const taken = new Set<string>();
  const called = (wanted: string) => {
    const base = wanted.replace(/[[\]:*?/\\\u0000-\u001f]/g, " ").trim().slice(0, 28).replace(/[\ud800-\udbff]$/, "").replace(/^['\s]+|['\s]+$/g, "") || "Sheet";
    // Excel keeps this name for itself.
    let name = /^history$/i.test(base) ? `${base} 1` : base;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base} ${i}`;
    taken.add(name.toLowerCase());
    return name;
  };
  const sheets: [string, string][] = [[called(job.lang === "vi" ? "Kết quả" : "Result"), front(job, clothes)], ...job.parts.flatMap(({ file, output }): [string, string][] => { const grid = gridOf(file, output); return grid ? [[called(grid.name), sheet(grid, job, clothes)]] : []; })];
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const files = {
    "[Content_Types].xml": `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}.worksheet+xml"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    "_rels/.rels": links([["rId1", "officeDocument", "xl/workbook.xml"], ["rId2", CORE, "docProps/core.xml"]]),
    "xl/workbook.xml": `${HEAD}<workbook xmlns="${S}" xmlns:r="${OFFICE}"><sheets>${sheets.map(([name], i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": links([...sheets.map((_, i): [string, string, string] => [`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`]), [`rId${sheets.length + 1}`, "styles", "styles.xml"]]),
    ...Object.fromEntries(sheets.map(([, text], i) => [`xl/worksheets/sheet${i + 1}.xml`, text])),
    "xl/styles.xml": clothes.write(), "docProps/core.xml": about(job),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
}
