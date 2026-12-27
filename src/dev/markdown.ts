import type { SyntaxNode } from "@lezer/common";
import { languageOf } from "./paint";

const safe = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
/** Signs that shape the text and are not part of it. */
const MARKS = new Set(["HeaderMark", "EmphasisMark", "CodeMark", "CodeInfo", "ListMark", "QuoteMark", "LinkMark", "URL", "LinkTitle", "LinkLabel", "StrikethroughMark", "TableDelimiter", "TaskMarker", "Comment", "CommentBlock", "LinkReference"]);
const TAGS: Record<string, string> = { Paragraph: "p", Blockquote: "blockquote", BulletList: "ul", OrderedList: "ol", ListItem: "li", Emphasis: "em", StrongEmphasis: "strong", Strikethrough: "del", TableRow: "tr", ...Object.fromEntries([1, 2, 3, 4, 5, 6].flatMap((n) => [[`ATXHeading${n}`, `h${n}`], [`SetextHeading${n}`, `h${n}`]])) };

/** Markdown as HTML. HTML inside of it is shown as text, never as HTML. */
export async function toHtml(text: string): Promise<string> {
  const found = await languageOf("page.md");
  if (!found) return `<pre>${safe(text)}</pre>`;
  const of = (node: SyntaxNode) => text.slice(node.from, node.to);
  /** What is between the children is text too. */
  const inside = (node: SyntaxNode): string => {
    let out = "", at = node.from;
    for (let child = node.firstChild; child; child = child.nextSibling) { out += safe(text.slice(at, child.from)) + show(child); at = child.to; }
    return out + safe(text.slice(at, node.to));
  };
  const show = (node: SyntaxNode): string => {
    const { name } = node;
    if (name === "TaskMarker") return /x/i.test(of(node)) ? "☑" : "☐";
    if (MARKS.has(name)) return "";
    if (name === "InlineCode") return `<code>${safe(of(node).replace(/^`+ ?| ?`+$/g, ""))}</code>`;
    if (name === "FencedCode" || name === "CodeBlock") return `<pre><code>${node.getChildren("CodeText").map((code) => safe(of(code))).join("\n")}</code></pre>`;
    if (name === "Link" || name === "Autolink") { const url = node.getChild("URL"); const to = url ? of(url) : ""; const label = name === "Link" ? inside(node) : safe(to); return /^https?:\/\//i.test(to) ? `<a href="${safe(to)}" target="_blank" rel="noopener noreferrer">${label}</a>` : `<span title="${safe(to)}">${label}</span>`; }
    if (name === "Image") return `<span class="image">${inside(node)}</span>`;
    if (name === "HorizontalRule") return "<hr>";
    if (name === "HardBreak") return "<br>";
    if (name === "Escape") return safe(of(node).slice(1));
    if (name === "Table") return `<table>${inside(node).replace(/\n/g, "")}</table>`;
    if (name === "TableHeader") return `<tr>${cells(node, "th")}</tr>`;
    if (name === "TableRow") return `<tr>${cells(node, "td")}</tr>`;
    const tag = TAGS[name];
    return tag ? `<${tag}>${inside(node).trim()}</${tag}>` : inside(node);
  };
  const cells = (node: SyntaxNode, tag: string) => node.getChildren("TableCell").map((cell) => `<${tag}>${inside(cell).trim()}</${tag}>`).join("");
  return inside(found.support.language.parser.parse(text).topNode);
}
