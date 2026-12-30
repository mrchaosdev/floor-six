/**
 * Writes src/dev/icons.json, the signs of files and folders, from two sets that are both under the MIT licence:
 *   node build/icons.mjs <themes/mocha of Catppuccin Perfect Icons> <icons/mocha of catppuccin/vscode-icons>
 * Only needed when the sets change.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [perfect, first] = process.argv.slice(2);
const theme = JSON.parse(readFileSync(join(perfect, "theme.json"), "utf8"));
const icons = {};
/** The inside of a picture. Nothing in it may be more than lines and shapes, for the page puts it in as it is. */
const take = (name, path) => {
  const text = readFileSync(path, "utf8").replace(/\s+/g, " ");
  const inside = /^\s*<svg [^>]*>(.*)<\/svg>\s*$/.exec(text)?.[1].trim();
  if (!inside || /<(?!\/?(path|g|circle|rect)\b)/.test(inside) || /\son|href|url\(|style=/i.test(inside)) throw Error(`${name} is more than a drawing.`);
  // The one light colour is that of the words around it.
  icons[name] = inside.replaceAll("#cdd6f4", "currentColor").replace(/> </g, "><");
};
for (const [name, { iconPath }] of Object.entries(theme.iconDefinitions)) take(name, join(perfect, iconPath));
take("folder_cursor", join(first, "folder_cursor.svg"));
take("folder_cursor__open", join(first, "folder_cursor_open.svg"));

const small = (all) => Object.fromEntries(Object.entries(all).map(([name, icon]) => [name.toLowerCase(), icon]));
const robots = [".claude", ".codex", ".gemini", ".windsurf", ".amazonq", ".augment", ".continue", ".opencode", ".kilocode", ".roo", ".cline", ".aider"];
const all = {
  licence: readFileSync(join(perfect, "../../LICENSE.txt"), "utf8"),
  icons,
  files: { ...small(theme.fileNames), "agents.md": "robots", "claude.md": "robots", "gemini.md": "robots" },
  // VS Code knows these by their language, and not by their ending.
  ends: { html: "html", htm: "html", ...small(theme.fileExtensions) },
  folders: { ...small(theme.folderNames), ".cursor": "folder_cursor", ...Object.fromEntries(robots.map((name) => [name, "folder_robot"])) },
};
// The set has names for a few pictures that it does not have.
for (const kind of ["files", "ends", "folders"]) all[kind] = Object.fromEntries(Object.entries(all[kind]).filter(([, icon]) => icons[icon]));
writeFileSync(new URL("../src/dev/icons.json", import.meta.url), `${JSON.stringify(all)}\n`);
console.log(`${Object.keys(icons).length} icons`);
