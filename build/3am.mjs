/**
 * 3AM from the code. It needs nothing but node to begin with, so it also works right after `git clone`.
 *   npm run 3am             builds what is behind and starts it
 *   npm run 3am:try         the same on a practice project, with prepared answers instead of an AI: no key and no cost
 *   npm run 3am:pack        one program with the page inside, in the folder `release`
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { putSource } from "./busybox.mjs";
import { tryUnix } from "./unix.mjs";
import { makeInstaller, tryInstaller } from "./windows.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), DIST = join(ROOT, "dist"), SERVER = join(ROOT, "server");
const windows = process.platform === "win32";
const [mode, ...rest] = process.argv.slice(2);

const stop = (why) => { console.error(`\n${why}\n`); process.exit(1); };
const has = (program) => spawnSync(program, ["--version"], { stdio: "ignore" }).status === 0;
const run = (program, args, options = {}) => { const { status } = spawnSync(program, args, { cwd: ROOT, stdio: "inherit", ...options }); if (status) process.exit(status); };
// On Windows npm is a script of the shell. Nothing of what comes from outside is in these words.
const npm = (words, options) => run(`npm ${words}`, [], { shell: true, ...options });
/** When something in here was changed last. */
const newest = (path) => (statSync(path).isDirectory() ? Math.max(0, ...readdirSync(path).map((name) => newest(join(path, name)))) : statSync(path).mtimeMs);

function ready() {
  if (Number(process.versions.node.split(".")[0]) < 22) stop("3AM needs Node.js 22 or newer: https://nodejs.org");
  if (!has("git")) stop("3AM needs git, the agents work on copies made with it: https://git-scm.com/downloads");
  if (!has("cargo")) stop(`3AM is written in Rust, and cargo is not here. Install it from https://rustup.rs${windows ? ", with the C++ build tools it asks for" : ""}, open a new terminal and try again.`);
}

function page(always) {
  if (!existsSync(join(ROOT, "node_modules"))) npm("ci");
  const built = join(DIST, "index.html");
  const parts = ["src", "public", "build", "test/sample-repo", "server/crates/floor-team/prompts", "index.html", "package.json", "vite.config.ts"];
  // The page of the program stands at the top of its address, whatever was built for another place before.
  if (always || !existsSync(built) || parts.some((part) => newest(join(ROOT, part)) > statSync(built).mtimeMs)) npm("run build", { env: { ...process.env, BASE_PATH: "" } });
}

/** What the licences of the libraries in the program ask for: their words travel along. */
function licences(target) {
  const all = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--filter-platform", target], { cwd: SERVER, maxBuffer: 1 << 28 }));
  const nodes = new Map(all.resolve.nodes.map((node) => [node.id, node])), packages = new Map(all.packages.map((one) => [one.id, one]));
  const seen = new Set(), next = [all.packages.find(({ name }) => name === "floor-server").id];
  // Only what ends up in the program, not what is used to build or test it.
  for (let id = next.pop(); id; id = next.pop()) if (!seen.has(id)) { seen.add(id); next.push(...nodes.get(id).deps.filter(({ dep_kinds }) => dep_kinds.some(({ kind }) => kind === null)).map(({ pkg }) => pkg)); }
  return [...seen].map((id) => packages.get(id)).filter(({ source }) => source).sort((a, b) => a.name.localeCompare(b.name)).map(({ name, version, license, license_file, repository, manifest_path }) => {
    if (!license && !license_file) stop(`${name} does not say what its licence is.`);
    const folder = dirname(manifest_path);
    const texts = readdirSync(folder).filter((file) => /^(licen[cs]e|copying|notice|unlicense)/i.test(file) && statSync(join(folder, file)).isFile()).map((file) => readFileSync(join(folder, file), "utf8").trim());
    return `${"=".repeat(80)}\n${name} ${version}: ${license ?? "see below"}\n${repository ?? ""}\n\n${texts.join("\n\n") || "Its package brings no text of the licence along."}\n`;
  }).join("\n");
}

/** Starts the finished program in an empty folder, the way somebody does who has nothing else of this. What it keeps goes to `data`, or away with the folder. */
async function tryOut(program, data) {
  const home = mkdtempSync(join(tmpdir(), "3am-"));
  const child = spawn(program, ["--no-open", "--port", "47300"], { cwd: home, env: { ...process.env, FLOOR_SIX_DATA: data ?? join(home, "data") }, stdio: ["ignore", "pipe", "inherit"] });
  try {
    const address = await new Promise((done, fail) => {
      let text = "";
      child.stdout.on("data", (piece) => { text += piece; const found = /http:\/\/127\.0\.0\.1:\d+/.exec(text); if (found) done(found[0]); });
      child.on("error", fail);
      child.on("exit", (code) => fail(new Error(`It ended with ${code}.`)));
      setTimeout(() => fail(new Error("It says nothing.")), 30_000).unref();
    });
    const index = await fetch(`${address}/?dev=1`), text = await index.text();
    const script = /src="(\/assets\/[^"]+\.js)"/.exec(text)?.[1];
    if (!index.ok || !script || !(await fetch(address + script)).ok) throw new Error("The page is not in it.");
    const { version } = await (await fetch(`${address}/api/dev/health`)).json();
    return version;
  } finally {
    const gone = new Promise((done) => child.once("exit", done));
    if (child.exitCode === null) { child.kill(); await gone; }
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

async function pack() {
  page(true);
  run("cargo", ["build", "--release", "--locked", "-p", "floor-server", "--features", "page"], { cwd: SERVER });
  const target = /host: (.+)/.exec(execFileSync("rustc", ["-vV"], { encoding: "utf8" }))[1].trim();
  const { target_directory, packages } = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--no-deps"], { cwd: SERVER, maxBuffer: 1 << 28 }));
  const { version } = packages.find(({ name }) => name === "floor-server");
  const system = { win32: "windows", darwin: "macos", linux: "linux" }[process.platform] ?? process.platform;
  const name = `3am-${version}-${system}-${process.arch}`, out = join(ROOT, "release"), folder = join(out, name), end = windows ? ".exe" : "";
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const program = join(folder, `3am${end}`);
  cpSync(join(target_directory, "release", `floor-server${end}`), program);
  cpSync(join(ROOT, "LICENSE"), join(folder, "LICENSE.txt"));
  cpSync(join(DIST, "licenses.md"), join(folder, "LICENSES-PAGE.md"));
  writeFileSync(join(folder, "LICENSES-SERVER.txt"), licences(target));
  if (windows) {
    cpSync(join(SERVER, "crates/floor-tools/box/NOTICE.md"), join(folder, "LICENSE-BUSYBOX.md"));
    cpSync(join(SERVER, "crates/floor-tools/box/LICENSE-GPL-2.txt"), join(folder, "LICENSE-GPL-2.txt"));
  }
  if (!windows) {
    cpSync(join(ROOT, "packaging/unix/install.sh"), join(folder, "install.sh"));
    cpSync(join(ROOT, "public/favicon.svg"), join(folder, "3am.svg"));
    chmodSync(join(folder, "install.sh"), 0o755);
  }
  cpSync(join(ROOT, "docs/3am.md"), join(folder, "README.md"));
  cpSync(join(ROOT, "docs/cai-3am.md"), join(folder, "DOC-TRUOC.md"));
  const tried = await tryOut(program);
  if (tried !== version) stop(`It says that it is ${tried}, and not ${version}.`);
  const file = `${name}${windows ? ".zip" : ".tar.gz"}`;
  // The one of Windows can write zip files. The one that comes with git cannot.
  run(windows ? join(process.env.SystemRoot, "System32", "tar.exe") : "tar", [windows ? "-acf" : "-czf", file, name], { cwd: out });
  const files = [file];
  if (!windows) {
    await tryUnix(join(out, file), name, version, tryOut);
    console.log("\nThe installer installs, and takes away what it installed.");
  }
  if (windows) {
    files.push(`${name}-setup.exe`);
    await makeInstaller({ folder, version, to: join(out, files[1]) });
    const why = await tryInstaller(join(out, files[1]), version);
    console.log(why ? `\nThe installer was not tried: ${why}.` : "\nThe installer installs, and takes away what it installed.");
  }
  const sizes = files.map((one) => {
    const bytes = readFileSync(join(out, one));
    writeFileSync(join(out, `${one}.sha256`), `${createHash("sha256").update(bytes).digest("hex")}  ${one}\n`);
    return `${join(out, one)}: ${(bytes.length / 1e6).toFixed(1)} MB`;
  });
  // Whoever publishes the program publishes this next to it.
  if (windows) console.log(`\n${putSource(out)}: the source of BusyBox, for the same page.`);
  console.log(`\n${sizes.join("\n")}\nThe program was tried and works.`);
}

ready();
if (mode === "pack") await pack();
else {
  page(false);
  const script = mode === "try" ? ["--practice", "--fake-model", join(SERVER, "crates/floor-team/scripts/repair.json")] : [];
  const child = spawn("cargo", ["run", "--release", "--quiet", "--manifest-path", join(SERVER, "Cargo.toml"), "-p", "floor-server", "--", "--page", DIST, ...script, ...rest], { cwd: ROOT, stdio: "inherit" });
  // Ctrl+C reaches the server as well, and it tidies up before it ends.
  process.on("SIGINT", () => {});
  child.on("exit", (code) => process.exit(code ?? 0));
}
