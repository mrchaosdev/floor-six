/**
 * What somebody has to download to see the first page, the desk of 3AM, and everything there is. It fails when one of them grows above its limit.
 *
 *   node build/weight.mjs [folder of the built page]
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const page = process.argv[2] ?? "dist", assets = join(page, "assets");
/** Kilobytes, packed as a server sends them. A little above what they were on the last day of 2026. Raise one only when what came with it is worth the wait. */
const LIMITS = { "first page": 155, "desk of 3AM": 280, "demo of 3AM": 310 };
/** Kilobytes on the disk, all files together. What reads a PDF is 1,700 of them, and is fetched by whoever adds one. */
const WHOLE = 9600;

const names = readdirSync(assets);
const read = (name) => readFileSync(join(assets, name));
/** A file and whatever it cannot start without. The sample project has such lines as well, about files that are not here. What is fetched later, when it is needed, is written `import(...)`. */
function withAll(name, found = new Set()) {
  if (found.has(name)) return found;
  found.add(name);
  if (name.endsWith(".js")) for (const [, next] of read(name).toString().matchAll(/(?:from|import)\s*["']\.\/([^"']+)["']/g)) if (names.includes(next)) withAll(next, found);
  return found;
}
const named = (start, holds = "") => {
  const all = names.filter((name) => name.startsWith(`${start}-`) && read(name).includes(holds));
  if (all.length !== 1) throw new Error(`There are ${all.length} files called ${start}. This check has to learn the new names.`);
  return all[0];
};
const entry = [...readFileSync(join(page, "index.html"), "utf8").matchAll(/assets\/([^"]+\.(?:js|css))/g)].map(([, name]) => name);
const always = [...entry, named("start")];
const desk = [...always, ...names.filter((name) => /^dev-.*\.css$/.test(name)), named("index", "dev-desk-work")];
// The desk with a real server, and without one: then the demo comes along.
const roots = { "first page": [...always, named("Rooms")], "desk of 3AM": desk, "demo of 3AM": [...desk, named("demo")] };

let heavy = false;
const say = (what, now, most) => { heavy ||= now > most; console.log(`${what}: ${Math.round(now)} kB, at most ${most}${now > most ? "  TOO HEAVY" : ""}`); };
for (const [what, from] of Object.entries(roots)) {
  const all = new Set(from.flatMap((name) => [...withAll(name)]));
  say(what, [...all].reduce((sum, name) => sum + gzipSync(read(name)).length, 0) / 1024, LIMITS[what]);
}
say("everything", readdirSync(page, { recursive: true }).map((name) => statSync(join(page, name))).reduce((sum, one) => sum + (one.isFile() ? one.size : 0), 0) / 1024, WHOLE);
process.exit(heavy ? 1 : 0);
