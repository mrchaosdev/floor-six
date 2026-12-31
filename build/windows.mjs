/** The installer for Windows, made of the packed folder. NSIS makes it: free, small, and it needs no installing itself. */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NSIS = "3.13", SHA256 = "ba63dffc4410ee89193e1cb5a41989991bd77c61068da17e3156d136b7b0b3d8";
const LISTED = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\3AM";
const SCRIPT = join(ROOT, "packaging/windows/3am.nsi");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** The tool, fetched once and checked against the number above. */
async function nsis() {
  const home = join(ROOT, "node_modules/.cache"), all = join(home, `nsis-${NSIS}`), program = join(all, "makensis.exe");
  if (existsSync(program)) return program;
  let bytes, why;
  for (let turn = 0; turn < 4 && !bytes; turn++) {
    if (turn) await sleep(turn * 5000);
    try {
      const answer = await fetch(`https://downloads.sourceforge.net/project/nsis/NSIS%203/${NSIS}/nsis-${NSIS}.zip`, { signal: AbortSignal.timeout(120_000) });
      const got = Buffer.from(await answer.arrayBuffer());
      if (createHash("sha256").update(got).digest("hex") === SHA256) bytes = got; else why = `status ${answer.status}, and not the file that is expected`;
    } catch (error) { why = error.message; }
  }
  if (!bytes) throw new Error(`NSIS ${NSIS} could not be fetched: ${why}.`);
  mkdirSync(home, { recursive: true });
  const work = mkdtempSync(join(home, "nsis-new-"));
  try {
    writeFileSync(join(work, "nsis.zip"), bytes);
    execFileSync(join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", "nsis.zip"], { cwd: work });
    renameSync(join(work, `nsis-${NSIS}`), all);
  } finally { rmSync(work, { recursive: true, force: true }); }
  return program;
}

/** The picture of the page as an icon of Windows. It is a grid of 16 by 16 dots, so it stays sharp at every size. */
export function icon(svg) {
  const dots = Array.from({ length: 256 }, () => "");
  const fill = (color, x, y, w, h) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) dots[b * 16 + a] = color; };
  for (const [, color, x, y, w, h] of svg.matchAll(/<path fill="#([0-9a-f]{6})" d="M(\d+) (\d+)h(\d+)v(\d+)H\d+z"\/>/g)) fill(color, +x, +y, +w, +h);
  const over = /<g fill="#([0-9a-f]{6})">/.exec(svg)?.[1];
  for (const [, x, y] of svg.matchAll(/<rect x="(\d+)" y="(\d+)"/g)) fill(over, +x, +y, 1, 1);
  if (!over || dots.includes("")) throw new Error("public/favicon.svg is drawn in another way now, and build/windows.mjs cannot read it.");
  const pictures = [16, 32, 48, 64].map((size) => {
    const head = Buffer.alloc(40), body = Buffer.alloc(size * size * 4), mask = Buffer.alloc((size / 8 + 3 & ~3) * size);
    // Twice the height, because the mask below counts as well.
    head.writeUInt32LE(40, 0); head.writeInt32LE(size, 4); head.writeInt32LE(size * 2, 8); head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const color = dots[Math.floor(y * 16 / size) * 16 + Math.floor(x * 16 / size)];
      body.writeUInt32LE((0xff000000 | parseInt(color, 16)) >>> 0, ((size - 1 - y) * size + x) * 4);
    }
    return { size, bytes: Buffer.concat([head, body, mask]) };
  });
  const list = Buffer.alloc(6 + 16 * pictures.length);
  list.writeUInt16LE(1, 2); list.writeUInt16LE(pictures.length, 4);
  let at = list.length;
  pictures.forEach(({ size, bytes }, n) => {
    const to = 6 + 16 * n;
    list[to] = size; list[to + 1] = size; list.writeUInt16LE(1, to + 4); list.writeUInt16LE(32, to + 6); list.writeUInt32LE(bytes.length, to + 8); list.writeUInt32LE(at, to + 12);
    at += bytes.length;
  });
  return Buffer.concat([list, ...pictures.map(({ bytes }) => bytes)]);
}

/** The files that the uninstaller takes away. All that is packed has to be among them, or it would stay behind. */
export const taken = () => [...readFileSync(SCRIPT, "utf8").matchAll(/^ {2}Delete "\$INSTDIR\\([^"]+)"/gm)].map(([, name]) => name);

export async function makeInstaller({ folder, version, to }) {
  const missing = readdirSync(folder).filter((name) => !taken().includes(name));
  if (missing.length) throw new Error(`The uninstaller in packaging/windows/3am.nsi would leave ${missing.join(", ")} behind.`);
  const program = await nsis(), work = mkdtempSync(join(tmpdir(), "3am-installer-"));
  try {
    const ico = join(work, "3am.ico");
    writeFileSync(ico, icon(readFileSync(join(ROOT, "public/favicon.svg"), "utf8")));
    execFileSync(program, ["/V2", "/WX", "/INPUTCHARSET", "UTF8", `/DVERSION=${version}`, `/DFROM=${folder}`, `/DICON=${ico}`, `/DTO=${to}`, SCRIPT], { stdio: "inherit" });
  } finally { rmSync(work, { recursive: true, force: true }); }
}

/** Installs it without a question, starts what was installed, and takes it away again. Says why when it did not try. */
export async function tryInstaller(file, version) {
  const listed = () => spawnSync("reg", ["query", LISTED], { stdio: "ignore" }).status === 0;
  const shortcut = join(process.env.APPDATA ?? join(homedir(), "AppData/Roaming"), "Microsoft/Windows/Start Menu/Programs/3AM.lnk");
  if (listed() || existsSync(shortcut)) return "3AM is installed on this computer, and trying it out would take that away";
  const all = mkdtempSync(join(tmpdir(), "3am-tried-")), folder = join(all, "with a space");
  try {
    // The folder comes last and without quotes, NSIS wants it so.
    const { status } = spawnSync(file, ["/S", `/D=${folder}`], { windowsVerbatimArguments: true, timeout: 120_000 });
    const said = status === 0 ? execFileSync(join(folder, "3am.exe"), ["--version"], { encoding: "utf8" }).trim() : "";
    if (said !== version || !listed() || !existsSync(shortcut)) throw new Error(`The installer ended with ${status}, and what it installed says "${said}".`);
    writeFileSync(join(folder, "mine.txt"), "not of 3AM");
    // It goes on from a copy of itself, so this comes back before it is done.
    spawnSync(join(folder, "uninstall.exe"), ["/S"], { timeout: 120_000 });
    for (let turn = 0; turn < 120 && (listed() || existsSync(shortcut)); turn++) await sleep(250);
    const left = readdirSync(folder);
    if (listed() || existsSync(shortcut) || left.join() !== "mine.txt") throw new Error(`After uninstalling there is still ${left.join(", ")}.`);
    return "";
  } finally { rmSync(all, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); }
}
