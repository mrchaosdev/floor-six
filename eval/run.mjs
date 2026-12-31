/**
 * Hands the twenty jobs to 3AM, says yes to every plan, and grades what comes back. With a real model this costs money.
 *
 *   node eval/run.mjs --list
 *   node eval/run.mjs --script <file.json> --only three-mistakes          prepared answers, no key and no cost
 *   node eval/run.mjs --model claude-sonnet-5-6 --most 5 [--budget 0.5] [--coders 1,3] [--times 3] [--only a,b] [--out results.jsonl]
 *   node eval/run.mjs --report results.jsonl [more.jsonl]
 *
 * The key comes from FLOOR_EVAL_KEY, and only the server gets it, in its memory. For another address than Claude: --address https://.../v1
 * and --price in,out,cached in dollars for a million tokens. --most is what all jobs together may cost, and --budget what one may.
 * `--coders 1,3` does every job with one who writes code and again with three. Who plans and who checks are there both times.
 */
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { away, grade, lay, somewhere } from "./grade.mjs";
import { SHOP, TASKS } from "./tasks.mjs";
import { report } from "./report.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const stop = (why) => { console.error(why); process.exit(2); };
const { values: given, positionals } = parseArgs({ allowPositionals: true, options: {
  list: { type: "boolean" }, report: { type: "boolean" }, script: { type: "string" }, model: { type: "string" }, address: { type: "string" }, price: { type: "string" },
  most: { type: "string" }, budget: { type: "string", default: "0.5" }, coders: { type: "string", default: "3" }, times: { type: "string", default: "1" }, only: { type: "string" }, out: { type: "string", default: "eval-results.local" },
  minutes: { type: "string", default: "15" }, server: { type: "string", default: join(ROOT, `server/target/release/floor-server${process.platform === "win32" ? ".exe" : ""}`) }, keep: { type: "boolean" },
} });
if (given.list) { for (const { id, kind, size, ask } of TASKS) console.log(`${id.padEnd(22)}${kind.padEnd(10)}${size.padEnd(6)}${ask}`); process.exit(0); }
if (given.report) { if (!positionals.length) stop("Which file?"); console.log(report(positionals.flatMap((file) => readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line))))); process.exit(0); }

const number = (name) => { const value = Number(given[name]); return Number.isFinite(value) && value > 0 ? value : stop(`--${name} has to be a number above nothing.`); };
const ids = given.only?.split(",") ?? TASKS.map(({ id }) => id), tasks = ids.map((id) => TASKS.find((task) => task.id === id) ?? stop(`There is no job ${id}. Try --list.`));
const coders = given.coders.split(",").map(Number), times = number("times"), budget = number("budget"), patience = number("minutes") * 60_000;
if (!coders.every((n) => Number.isInteger(n) && n >= 1 && n <= 6)) stop("--coders takes numbers from 1 to 6.");
const key = process.env.FLOOR_EVAL_KEY;
// Nothing that is started from here gets to see it.
delete process.env.FLOOR_EVAL_KEY;
if (!given.script && (!given.model || (!key && !given.address))) stop("Needs --script, or --model and the key in FLOOR_EVAL_KEY.");
if (!given.script && !given.most) stop("Say with --most how many dollars all of it may cost.");
const most = given.script ? Infinity : number("most");
if (!existsSync(given.server)) stop(`There is no server at ${given.server}. Build it: cargo build --release -p floor-server, in the folder server.`);

const home = await somewhere("home");
const child = spawn(resolve(given.server), ["--no-open", "--port", "47800", ...(given.script ? ["--fake-model", resolve(given.script)] : [])], { cwd: home, env: { ...process.env, FLOOR_SIX_DATA: join(home, "data") }, stdio: ["ignore", "pipe", "inherit"] });
let ended = false;
child.on("exit", () => { ended = true; });
const { origin, token } = await new Promise((done, fail) => {
  let text = "";
  child.stdout.on("data", (piece) => { text += piece; const found = /(http:\/\/127\.0\.0\.1:\d+)\S*token=(\S+)/.exec(text); if (found) done({ origin: found[1], token: found[2] }); });
  child.on("error", fail); child.on("exit", (code) => fail(new Error(`The server ended with ${code}.`)));
});
async function call(method, path, body) {
  const answer = await fetch(`${origin}/api/dev${path}`, { method, headers: { "x-floor-six-token": token, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!answer.ok) { const { code, message, detail } = await answer.json().catch(() => ({ message: `HTTP ${answer.status}` })); throw Object.assign(new Error([message, detail].filter(Boolean).join(" ")), { code }); }
  return answer.status === 204 ? undefined : answer.json();
}

/** Everything that happens on the server, for as long as `hear` does not say that it was enough. */
async function listen(hear, signal) {
  const answer = await fetch(`${origin}/api/dev/events?after=0`, { headers: { "x-floor-six-token": token }, signal });
  let text = "";
  for await (const piece of answer.body.pipeThrough(new TextDecoderStream())) {
    text += piece;
    for (let end = text.indexOf("\n\n"); end >= 0; end = text.indexOf("\n\n")) {
      const data = text.slice(0, end).split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5)).join("\n");
      text = text.slice(end + 2);
      if (data && await hear(JSON.parse(data))) return;
    }
  }
  throw new Error("The server stopped talking.");
}

async function run(task, crew) {
  const project = await somewhere(task.id), start = Date.now();
  const seen = { state: "", usd: 0, parts: 0, asked: 0, back: 0, red: 0, trouble: "" };
  try {
    await lay(project, { ...SHOP, ...task.start });
    const git = (...words) => execFileSync("git", ["-C", project, "-c", "user.name=An", "-c", "user.email=an@shop.example", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...words], { stdio: "ignore" });
    git("init", "-b", "main"); git("add", "-A"); git("commit", "-m", "Open the corner shop");
    const { id } = await call("POST", "/projects", { path: project });
    await call("PUT", "/crew", crew);
    const job = await call("POST", "/jobs", { project: id, text: task.ask, budget: given.script ? null : budget, trust: "inFolder", files: [] });
    let plan = null, approved = false, late = false;
    const timer = setTimeout(() => { late = true; void call("POST", `/jobs/${job.id}/control`, { action: "stop", agent: null }).catch(() => {}); }, patience);
    try {
      await listen(async ({ job: whose, body }) => {
        if (whose !== job.id && body.job?.id !== job.id) return false;
        if (body.kind === "plan") { plan = body.plan; seen.parts = plan.parts.length; }
        if (body.kind === "ask") { seen.asked++; await call("POST", `/asks/${body.ask.id}`, { answer: "no" }).catch(() => {}); }
        if (body.kind === "review" && !body.review.passed) seen.back++;
        if (body.kind === "run" && body.run.test && body.run.state === "failed") seen.red++;
        if (body.kind === "trouble") seen.trouble = body.message;
        if (body.kind === "job") { seen.state = body.job.state; seen.usd = body.job.spend.usd; }
        if (seen.state === "approval" && plan && !approved) { approved = true; await call("POST", `/jobs/${job.id}/approve`, { plan }); }
        return ["ready", "stopped", "failed"].includes(seen.state);
      }, AbortSignal.timeout(patience + 60_000));
    } finally { clearTimeout(timer); }
    const seconds = Math.round((Date.now() - start) / 1000);
    if (seen.state !== "ready") return { ...seen, seconds, passed: false, why: late ? "it took too long" : `the job ended as ${seen.state}. ${seen.trouble}` };
    await call("POST", `/jobs/${job.id}/accept`, { files: null });
    return { ...seen, seconds, ...(await grade(task, project)) };
  } finally { if (given.keep) console.log(`  ${project}`); else await away(project).catch(() => {}); }
}

let spent = 0, failed = 0;
try {
  if (!given.script) {
    if (given.address) {
      const [input, output, cached] = (given.price ?? stop("--address needs --price in,out,cached.")).split(",").map(Number);
      await call("PUT", "/makers/own", { address: given.address, key: key ?? "", keep: false, models: [{ name: given.model, price: { input, output, cached } }] });
    } else await call("PUT", "/makers/claude", { key, keep: false });
    await call("PUT", "/limit", { usd: most });
  }
  const { mates } = await call("GET", "/crew"), writers = mates.filter(({ role }) => role === "coder"), model = given.model;
  const crewOf = (n) => {
    const all = Array.from({ length: n }, (_, at) => writers[at] ?? { ...writers[0], id: `moi-${at}`, name: `Moi ${at}` });
    return { mates: [mates.find(({ role }) => role === "lead"), ...all, mates.find(({ role }) => role === "checker")].map((mate) => ({ ...mate, skills: [], ...(model ? { model } : {}) })), skills: [] };
  };
  await mkdir(dirname(resolve(given.out)), { recursive: true });
  all: for (let round = 1; round <= times; round++) for (const task of tasks) for (const n of coders) {
    if (ended) throw new Error("The server ended.");
    // The price of a call is only known afterwards, so there has to be room for a whole job.
    if (spent + budget > most) { console.log(`Stopped before ${task.id}: ${spent.toFixed(2)} dollars are spent, and one more job may cost ${budget}.`); break all; }
    const row = { task: task.id, kind: task.kind, size: task.size, coders: n, round, model: model ?? "script", at: new Date().toISOString(), ...(await run(task, crewOf(n)).catch((error) => ({ passed: false, broken: true, seconds: 0, usd: null, why: error.message }))) };
    // Without a price nobody can say what is left, so the most it may have cost counts.
    spent += row.usd ?? (given.script ? 0 : budget);
    failed += row.passed ? 0 : 1;
    appendFileSync(given.out, `${JSON.stringify(row)}\n`);
    console.log(`${row.passed ? "ok  " : row.broken ? "??  " : "FAIL"} ${task.id}, ${n} writing, ${row.seconds} s, ${row.usd == null ? "price not known" : `$${row.usd.toFixed(3)}`}${row.passed ? "" : `\n     ${row.why.replaceAll("\n", "\n     ")}`}`);
  }
} finally {
  if (!ended) { const gone = new Promise((done) => child.once("exit", done)); child.kill(); await gone; }
  await away(home).catch(() => {});
}
process.exit(failed ? 1 : 0);
