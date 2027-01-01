/**
 * Memory, idle work and the time to open of 3AM next to VS Code, with the same project and the same file. Windows only.
 *
 *   node build/measure.mjs --project <folder> --file <file in it> [--server <floor-server.exe>] [--page <built page>] [--code <Code.exe>] [--rounds 3] [--only 3AM] [--check [--busy]]
 *
 * With --check it fails when 3AM is above one of the LIMITS. With --busy the work does not count, for a computer that others use at the same time.
 *
 * Every round starts with empty settings in a temporary folder, so nothing of yours is read or changed, and only programs
 * that were started here are ended. Memory is the private working set, the number of the task manager, of every program below the first one.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { builtServer } from "./program.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const { values: given } = parseArgs({ options: {
  project: { type: "string" }, file: { type: "string" }, rounds: { type: "string", default: "3" }, settle: { type: "string", default: "30" },
  server: { type: "string" }, page: { type: "string", default: join(ROOT, "dist") },
  only: { type: "string" }, check: { type: "boolean", default: false }, busy: { type: "boolean", default: false },
  code: { type: "string", default: join(process.env.LOCALAPPDATA ?? "", "Programs/Microsoft VS Code/Code.exe") },
  edge: { type: "string", default: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" },
} });
if (process.platform !== "win32" || !given.project || !given.file) { console.error("Windows only. Needs --project and --file."); process.exit(2); }
given.server ??= builtServer();
const project = resolve(given.project), PORT = 47390, SIZE = "--window-size=1600,950";
/** What 3AM may need at most: megabytes, seconds to open and percent of one core while nothing happens. docs/dev-speed.md says the same. */
const LIMITS = { all: 300, server: 50, page: 250, opened: 6, work: 10 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Every program below `roots` or with the folder `home` in its command, because Edge hands over to another one and ends. With its private memory in bytes and the seconds of work it did so far. */
function family(roots, home) {
  const mark = basename(home);
  const ask = "$m=@{}; Get-CimInstance Win32_PerfRawData_PerfProc_Process | % { $m[[int]$_.IDProcess]=$_.WorkingSetPrivate }; Get-CimInstance Win32_Process | % { [pscustomobject]@{ id=$_.ProcessId; up=$_.ParentProcessId; name=$_.Name; line=$_.CommandLine; born=$_.CreationDate.Ticks; mb=$m[[int]$_.ProcessId]; cpu=($_.KernelModeTime+$_.UserModeTime)/1e7 } } | ConvertTo-Json -Compress";
  // Windows sometimes stops answering such questions until it is started again. Then this says so instead of waiting forever.
  const answer = spawnSync("powershell", ["-NoProfile", "-Command", ask], { encoding: "utf8", maxBuffer: 1 << 28, timeout: 90_000, killSignal: "SIGKILL" });
  if (answer.error) throw new Error(`Windows does not say what its programs need (${answer.error.message}). Restart the computer and try again.`);
  const all = JSON.parse(answer.stdout);
  const found = all.filter(({ id, line }) => roots.includes(id) || line?.includes(mark));
  // A number is used again after a while, so a child has to be younger than its parent.
  for (const one of found) found.push(...all.filter((next) => next.up === one.id && next.born >= one.born && !found.includes(next)));
  if (!found.length) throw new Error("The programs are gone.");
  return found;
}

async function tab(port, fits) {
  while (true) {
    try { const one = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(fits); if (one) return one.webSocketDebuggerUrl; } catch { /* not there yet */ }
    await sleep(50);
  }
}
/** Waits until `code` is true in the page. */
async function until(address, code) {
  const line = new WebSocket(address);
  await new Promise((done) => { line.onopen = done; });
  let n = 0;
  const ask = () => new Promise((done) => { line.onmessage = ({ data }) => done(JSON.parse(data).result?.result?.value); line.send(JSON.stringify({ id: ++n, method: "Runtime.evaluate", params: { expression: code } })); });
  const end = Date.now() + 60_000;
  while (!(await ask())) { if (Date.now() > end) throw new Error(`Never: ${code}`); await sleep(50); }
  line.close();
}

const programs = {
  "3AM": async (home) => {
    const server = spawn(given.server, ["--no-open", "--port", String(PORT + 1), "--page", given.page], { cwd: home, env: { ...process.env, FLOOR_SIX_DATA: join(home, "data") } });
    const address = await new Promise((done, fail) => { let text = ""; server.stdout.on("data", (piece) => { text += piece; const found = /http:\S+/.exec(text); if (found) done(found[0]); }); server.on("error", fail); server.on("exit", () => fail(new Error("The server ended."))); });
    const { origin, hash } = new URL(address);
    const answer = await fetch(`${origin}/api/dev/projects`, { method: "POST", headers: { "x-floor-six-token": hash.slice(7), "content-type": "application/json" }, body: JSON.stringify({ path: project }) });
    if (!answer.ok) throw new Error(await answer.text());
    const edge = spawn(given.edge, [`--user-data-dir=${join(home, "edge")}`, `--remote-debugging-port=${PORT}`, "--no-first-run", "--no-default-browser-check", SIZE, `--app=${address}`], { stdio: "ignore" });
    const page = await tab(PORT, ({ type, url }) => type === "page" && url.startsWith(origin));
    // The page asks which project first. A click is what a person does there as well.
    await until(page, "(()=>{if(document.querySelector('.dev-tree-list'))return true;document.querySelector('.dev-open-last li button')?.click();return false})()");
    await until(page, `(()=>{const file=[...document.querySelectorAll('.dev-tree-list *')].find((one)=>!one.childElementCount&&one.textContent===${JSON.stringify(given.file)});if(!document.querySelector('.cm-line'))file?.click();return Boolean(document.querySelector('.cm-line'))})()`);
    return [server, edge];
  },
  "VS Code": async (home) => {
    const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env;
    const code = spawn(given.code, [`--user-data-dir=${join(home, "user")}`, `--extensions-dir=${join(home, "extensions")}`, `--remote-debugging-port=${PORT}`, "--disable-workspace-trust", "--skip-welcome", "--skip-release-notes", "--disable-telemetry", "--disable-updates", "--new-window", SIZE, project, "--goto", join(project, given.file)], { stdio: "ignore", env });
    const page = await tab(PORT, ({ type, url }) => type === "page" && url.includes("workbench"));
    await until(page, "Boolean(document.querySelector('.explorer-folders-view .monaco-list-row') && document.querySelector('.editor-instance .view-line'))");
    return [code];
  },
};

const kindOf = ({ name, line }) => {
  if (/floor-server/i.test(name)) return "server";
  if (/^(powershell|pwsh|conhost|cmd|openconsole)/i.test(name)) return "terminal";
  return /--type=renderer/.test(line ?? "") ? "page" : "rest";
};
const sum = (all, of) => all.reduce((total, one) => total + of(one), 0);
const middle = (all) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)];
const results = {};
for (let round = 0; round < Number(given.rounds); round++) for (const [name, open] of Object.entries(programs).filter(([name]) => !given.only || name === given.only)) {
  const home = mkdtempSync(join(tmpdir(), "3am-measure-"));
  let started = [], roots = [];
  try {
    const start = performance.now();
    started = await open(home);
    roots = started.map(({ pid }) => pid);
    const opened = (performance.now() - start) / 1000;
    await sleep(Number(given.settle) * 1000);
    const first = family(roots, home), from = performance.now();
    await sleep(20_000);
    const last = family(roots, home), seconds = (performance.now() - from) / 1000;
    const mb = (kind) => sum(last.filter((one) => !kind || kindOf(one) === kind), (one) => Number(one.mb ?? 0)) / 1048576;
    const busy = (kind) => sum(last.filter((one) => !kind || kindOf(one) === kind), (one) => one.cpu - (first.find(({ id }) => id === one.id)?.cpu ?? 0)) / seconds * 100;
    const row = { opened, all: mb(), server: mb("server"), page: mb("page"), terminal: mb("terminal"), rest: mb("rest"), programs: last.length, work: busy(), pageWork: busy("page"), serverWork: busy("server"), restWork: busy("rest") };
    (results[name] ??= []).push(row);
    console.log(name, JSON.stringify(Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Math.round(value * 10) / 10]))));
  } finally {
    // Some start another one while they are being ended.
    for (let turn = 0; turn < 5; turn++) {
      let left = [];
      try { left = family(roots, home).reverse(); } catch { for (const one of started) spawnSync("taskkill", ["/PID", String(one.pid), "/T", "/F"], { stdio: "ignore" }); break; }
      for (const { id } of left) try { process.kill(id); } catch { /* gone already */ }
      await sleep(500);
    }
    await sleep(2000);
    try { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { console.error(`Left behind: ${home}`); }
  }
}
console.log("\nThe middle one of all rounds");
for (const [name, rows] of Object.entries(results)) console.log(name, Object.fromEntries(Object.keys(rows[0]).map((key) => [key, Math.round(middle(rows.map((row) => row[key])) * 10) / 10])));
const over = !given.check ? [] : Object.entries(LIMITS).filter(([key, most]) => !(given.busy && key === "work") && middle(results["3AM"].map((row) => row[key])) > most);
for (const [key, most] of over) console.error(`3AM is above its limit: ${key} may be ${most} at most.`);
process.exit(over.length ? 1 : 0);
