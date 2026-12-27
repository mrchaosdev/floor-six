import type { Finished } from "../past";
import { takeaway } from "@/content/takeaway";

/** Text inside XML. Signs that no XML file may hold, such as a bell or half a pair, would keep the whole file from opening. */
export const xml = (text: unknown) => String(text ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
  .replace(/[&<>"]/g, (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[sign]!);
export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
export const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

/** Where a result comes from. It goes at the top of every file that leaves the page. */
export function originOf(job: Finished): string {
  const { origin } = takeaway(job.lang);
  const [name, meaning] = job.real ? origin.real : origin.sample;
  return `${name}. ${meaning}${job.edited ? ` ${origin.edited}` : ""}`;
}
export const titleOf = (job: Finished) => ("title" in job.final && job.final.title) || job.ask.split("\n", 1)[0];
export const about = (job: Finished) => `${HEAD}<cp:coreProperties xmlns:cp="${PACKAGE}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(titleOf(job))}</dc:title><dc:description>${xml(originOf(job))}</dc:description><dcterms:created xsi:type="dcterms:W3CDTF">${new Date(job.at).toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`;
/** The list of what points where, as both kinds of file want it. */
export const links = (list: [id: string, type: string, target: string][]) => `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith("http") ? type : `${OFFICE}/${type}`}" Target="${target}"/>`).join("")}</Relationships>`;
export const CORE = `${PACKAGE}/relationships/metadata/core-properties`;
