import { strToU8, zipSync } from "fflate";
import { takeaway } from "@/content/takeaway";
import { pieces } from "../fill";
import { money, type Output } from "../outputs";
import type { Finished } from "../past";
import { about, CORE, HEAD, links, OFFICE, originOf, PACKAGE, titleOf, xml } from "./xml";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const run = (text: string, more = "") => (text ? `<w:r>${more ? `<w:rPr>${more}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>` : "");
/** The gaps to fill in are yellow here too. */
const runs = (text: string) => pieces(String(text ?? "").replace(/\s*\n\s*/g, " ")).map((piece, i) => run(piece, i % 2 ? '<w:highlight w:val="yellow"/>' : "")).join("");
const line = (text: string, style = "", more = "") => `<w:p>${style || more ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${more}</w:pPr>` : ""}${runs(text)}</w:p>`;
const item = (text: string, list = 1) => line(text, "ListParagraph", `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${list}"/></w:numPr>`);
/** A paragraph that starts with a dot or a box is a line of a list. */
const body = (text: string) => String(text ?? "").split(/\n+/).filter((one) => one.trim()).map((one) => (/^□ /.test(one) ? item(one.slice(2), 2) : /^• /.test(one) ? item(one.slice(2)) : line(one))).join("");

function table(columns: string[], rows: string[][]): string {
  // A table without columns would keep Word from opening the file.
  if (!columns.length) return "";
  // A column takes the room its longest cell asks for, within reason.
  const wants = columns.map((name, i) => Math.min(38, Math.max(5, ...[name, ...rows.map((cells) => String(cells[i] ?? ""))].map((text) => text.length))));
  const all = wants.reduce((sum, one) => sum + one, 0);
  const width = wants.map((one) => Math.floor((9600 * one) / all));
  const cell = (text: string, i: number, head: boolean) => `<w:tc><w:tcPr><w:tcW w:w="${width[i]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E7ECE4"/>' : ""}</w:tcPr>${line(text, head ? "TableHead" : "TableText")}</w:tc>`;
  const row = (cells: string[], head = false) => `<w:tr><w:trPr><w:cantSplit/>${head ? "<w:tblHeader/>" : ""}</w:trPr>${columns.map((_, i) => cell(String(cells[i] ?? ""), i, head)).join("")}</w:tr>`;
  // Word wants a paragraph between two tables, and at the end of the page.
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="0420" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${width.map((one) => `<w:gridCol w:w="${one}"/>`).join("")}</w:tblGrid>${row(columns, true)}${rows.map((cells) => row(cells)).join("")}</w:tbl>${line("", "TableText")}`;
}
function sheet(it: Output, vi: boolean): string {
  switch (it.type) {
    case "text": return body(it.body);
    case "table": return table(it.columns, it.rows) + body(it.note);
    case "chart": return table(["", ...it.labels], it.series.map(({ name, values }) => [name, ...values.map(String)])) + body(it.note);
    case "poster": return it.lines.map((one) => line(one, "Subtitle")).join("");
    case "page": return body(it.intro) + it.items.map(({ name, price }) => item(`${name}${price ? `, ${money(price, vi)}` : ""}`)).join("") + line(`[ ${it.button} ]`);
    case "floor": return it.rooms.map((room) => item(room)).join("") + line(`${it.desks}`);
    case "final": return body(it.summary);
  }
}
const named = (it: Output) => (it.type === "poster" ? it.headline : it.title);

const STYLES = (vi: boolean) => {
  const style = (id: string, name: string, para: string, letters: string, more = "") => `<w:style w:type="paragraph" ${id === "Normal" ? 'w:default="1" ' : ""}w:styleId="${id}"><w:name w:val="${name}"/>${id === "Normal" ? "" : '<w:basedOn w:val="Normal"/>'}${more}<w:qFormat/><w:pPr>${para}</w:pPr><w:rPr>${letters}</w:rPr></w:style>`;
  const size = (half: number) => `<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>`;
  return `${HEAD}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/>${size(23)}<w:lang w:val="${vi ? "vi-VN" : "en-US"}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${
    style("Normal", "Normal", "", "")}${style("Title", "Title", '<w:spacing w:before="200" w:after="160" w:line="240" w:lineRule="auto"/>', `<w:b/>${size(44)}`)}${
    style("Heading1", "heading 1", '<w:keepNext/><w:spacing w:before="360" w:after="100"/><w:outlineLvl w:val="0"/>', `<w:b/>${size(30)}`)}${
    style("Heading2", "heading 2", '<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>', `<w:b/>${size(26)}`)}${
    style("Subtitle", "Subtitle", '<w:jc w:val="center"/>', size(28))}${style("ListParagraph", "List Paragraph", '<w:spacing w:after="60"/><w:ind w:left="454"/>', "")}${
    style("Origin", "Origin", '<w:pBdr><w:bottom w:val="dashed" w:sz="8" w:space="4" w:color="26283A"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="FFE7A3"/>', "<w:b/>")}${
    style("FileName", "File name", '<w:keepNext/><w:spacing w:after="80"/>', `<w:color w:val="5D6078"/>${size(19)}`)}${
    style("TableText", "Table text", '<w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/>', size(21))}${style("TableHead", "Table head", '<w:keepNext/><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/>', `<w:b/>${size(21)}`)}<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="8A8F85"/>`).join("")}</w:tblBorders></w:tblPr></w:style></w:styles>`;
};
const NUMBERING = `${HEAD}<w:numbering xmlns:w="${W}">${["•", "☐"].map((sign, i) => `<w:abstractNum w:abstractNumId="${i}"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${sign}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="454" w:hanging="340"/></w:pPr>${i ? '<w:rPr><w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol" w:hint="default"/></w:rPr>' : ""}</w:lvl></w:abstractNum>`).join("")}<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;

/** The result as a Word file: the label, the summary, what to check, then every part with its table or list. */
export function toDocx(job: Finished): Uint8Array {
  const vi = job.lang === "vi";
  const { final } = job;
  const pages = [
    line(originOf(job), "Origin", job.real ? '<w:shd w:val="clear" w:color="auto" w:fill="CFE6FF"/>' : ""), line(titleOf(job), "Title"), sheet(final, vi),
    ...(final.type === "final" && final.review.length ? [line(takeaway(job.lang).check, "Heading2"), ...final.review.map((one) => item(one, 2))] : []),
    ...job.parts.flatMap(({ file, output }) => [line(named(output), "Heading1"), line(file, "FileName"), sheet(output, vi)]),
  ].join("");
  const files = {
    "[Content_Types].xml": `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[["word/document", "document.main"], ["word/styles", "styles"], ["word/numbering", "numbering"]].map(([name, type]) => `<Override PartName="/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    "_rels/.rels": links([["rId1", "officeDocument", "word/document.xml"], ["rId2", CORE, "docProps/core.xml"]]),
    "word/document.xml": `${HEAD}<w:document xmlns:w="${W}" xmlns:r="${OFFICE}"><w:body>${pages}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    "word/_rels/document.xml.rels": links([["rId1", "styles", "styles.xml"], ["rId2", "numbering", "numbering.xml"]]),
    "word/styles.xml": STYLES(vi), "word/numbering.xml": NUMBERING, "docProps/core.xml": about(job),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
}
