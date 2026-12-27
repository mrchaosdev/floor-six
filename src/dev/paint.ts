import { HighlightStyle, LanguageDescription, type LanguageSupport } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { highlightTree, tags as t } from "@lezer/highlight";
import { nameOf } from "./tree";

/** The colours of code at three in the morning. All of them can be read on the dark ground. */
export const COLORS = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword, t.moduleKeyword], color: "#ffb86b" },
  { tag: [t.string, t.special(t.string), t.inserted], color: "#a5dc86" },
  { tag: [t.regexp, t.escape, t.link, t.url], color: "#7fdcc9" },
  { tag: [t.number, t.bool, t.null, t.atom, t.unit, t.color], color: "#ff9fb0" },
  { tag: [t.comment, t.quote, t.processingInstruction], color: "#929cc9", fontStyle: "italic" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName, t.macroName], color: "#8fc7ff" },
  { tag: [t.typeName, t.className, t.namespace, t.tagName, t.changed], color: "#f5d76b" },
  { tag: [t.propertyName, t.attributeName, t.definition(t.propertyName)], color: "#c3cbff" },
  { tag: [t.definition(t.variableName), t.variableName], color: "#e6eaff" },
  { tag: [t.operator, t.punctuation, t.bracket, t.separator, t.meta], color: "#aab4de" },
  { tag: t.heading, color: "#f5d76b", fontWeight: "700" },
  { tag: t.strong, fontWeight: "700" }, { tag: t.emphasis, fontStyle: "italic" }, { tag: t.strikethrough, textDecoration: "line-through" },
  { tag: [t.deleted, t.invalid], color: "#ff938b" },
]);

/** What a file is written in, going by its name. Fetched when it is needed, null when nobody knows. */
export async function languageOf(path: string): Promise<{ name: string; support: LanguageSupport } | null> {
  const found = LanguageDescription.matchFilename(languages, nameOf(path));
  try { return found ? { name: found.name, support: await found.load() } : null; } catch { return null; }
}

export type Span = { text: string; look: string };
/** Colours lines that are shown outside of the editor. */
export function paintLines(lines: string[], support: LanguageSupport): Span[][] {
  const text = lines.join("\n");
  const out: Span[][] = [[]];
  const add = (piece: string, look: string) => piece.split("\n").forEach((part, n) => { if (n) out.push([]); if (part) out[out.length - 1].push({ text: part, look }); });
  let at = 0;
  highlightTree(support.language.parser.parse(text), COLORS, (from, to, look) => { if (from > at) add(text.slice(at, from), ""); add(text.slice(from, to), look); at = to; });
  add(text.slice(at), "");
  return out;
}
/** The rules behind the names of the colours, for a page without an editor. */
export const COLOR_RULES = COLORS.module?.getRules() ?? "";
