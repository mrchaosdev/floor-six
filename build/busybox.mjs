/**
 * The source of the BusyBox inside 3AM for Windows. Its licence asks that it lies where the program is downloaded.
 *   node build/busybox.mjs      puts it into the folder `release`
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), BOX = join(ROOT, "server/crates/floor-tools/box");

/** What the notice says, after a look whether the program in the box really is that one. */
export function whichSource() {
  const notice = readFileSync(join(BOX, "NOTICE.md"), "utf8");
  const commit = /commit `([0-9a-f]{40})`/.exec(notice)?.[1], from = /<(https:\/\/github\.com\/[^>]+\/busybox-w32)>/.exec(notice)?.[1], file = /`(busybox-w32-[0-9a-f]+-source\.tar\.gz)`/.exec(notice)?.[1];
  if (!commit || !from || !file) throw new Error("NOTICE.md no longer says which source belongs to busybox.exe.");
  const short = commit.slice(0, 9);
  if (!file.includes(short)) throw new Error(`NOTICE.md names the file ${file}, and the commit ${short}.`);
  // The program carries the commit it was built from in the first line of its help.
  if (!readFileSync(join(BOX, "busybox.exe")).includes(`-g${short}`)) throw new Error(`busybox.exe was not built from ${short}. Bring NOTICE.md up to date.`);
  return { commit, from, file };
}

/** Git checks what it gets against the number of the commit, so this is that source or nothing. */
export function putSource(out) {
  const { commit, from, file } = whichSource(), target = join(out, file);
  if (existsSync(target)) return target;
  mkdirSync(out, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), "busybox-"));
  const git = (...words) => execFileSync("git", ["-C", work, ...words], { stdio: ["ignore", "ignore", "inherit"] });
  try {
    git("init", "--quiet");
    git("fetch", "--quiet", "--depth", "1", from, commit);
    // Under another name until it is whole, or a broken one would be taken for the source next time.
    git("-c", "core.autocrlf=false", "archive", "--format=tar.gz", `--prefix=${file.replace(/\.tar\.gz$/, "")}/`, "-o", `${target}.part`, commit);
    renameSync(`${target}.part`, target);
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    rmSync(`${target}.part`, { force: true });
  }
  return target;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(putSource(join(ROOT, "release")));
