/**
 * The office has two servers: `src/server/` for Node and `classic` in the program of 3AM. Both get the same questions here,
 * and what they send to the makers and say to the page has to be the same, word for word.
 *   cargo build -p floor-server --example office, then: node test/office-both.mjs <the program it made>
 */
import assert from "node:assert/strict";
import { createServer as createHttp } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { passOn, startOffice } from "./office-rust.mjs";

const program = process.argv[2];
if (!program) { console.error("Say where the program is."); process.exit(2); }
const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
const { handle } = await vite.ssrLoadModule("/src/server/server.ts");
const rust = await startOffice(program);

/** What the makers were sent since the last look. Only what we decide: a library adds more about itself. */
let sent = [];
let reply = () => ({ status: 200, body: "{}" });
const OURS = ["authorization", "x-goog-api-key", "anthropic-version", "anthropic-beta", "content-type", "x-own", "accept"];
const maker = createHttp(async (request, response) => {
  let body = "";
  for await (const part of request) body += part;
  const headers = Object.fromEntries(OURS.filter((name) => request.headers[name]).map((name) => [name, request.headers[name]]));
  // Without a body it does not matter what kind it would be, and nobody reads what kinds are welcome.
  if (request.method === "GET") delete headers["content-type"];
  if (!request.url.startsWith("/own")) delete headers.accept;
  sent.push({ method: request.method, url: request.url, headers, body });
  const { status, body: text, headers: more } = reply(request, body);
  response.writeHead(status, { "content-type": "application/json", ...more }).end(text);
});
const listen = (server) => new Promise((go) => server.listen(0, "127.0.0.1", () => go(server.address().port)));
const at = `http://127.0.0.1:${await listen(maker)}`;
let compared = 0;
// Somebody else every hundred questions, or both would only say that it is too much.
const caller = () => `127.0.0.${1 + Math.floor(compared / 100)}`;
const node = await listen(createHttp((request, response) => { Object.defineProperty(request.socket, "remoteAddress", { value: caller(), configurable: true }); void handle(request, response); }));
const other = await listen(createHttp((request, response) => passOn(rust, caller(), request, response)));
for (const name of ["ANTHROPIC_BASE_URL", "GOOGLE_GEMINI_BASE_URL"]) process.env[name] = at;
Object.assign(process.env, { OPENAI_BASE_URL: `${at}/v1`, DEEPSEEK_BASE_URL: `${at}/deepseek`, ZAI_BASE_URL: `${at}/glm` });
for (const name of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "DEEPSEEK_API_KEY", "ZAI_API_KEY"]) delete process.env[name];

async function ask(port, { method = "POST", query = "", headers = { "content-type": "application/json" }, body }) {
  sent = [];
  const answer = await fetch(`http://127.0.0.1:${port}/api/floor-six${query}`, { method, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  const text = await answer.text();
  // The library for Claude adds where it asked, and the old one of Gemini shows the whole answer.
  const tidy = text.replace(/ \(path: [^)]*\)/g, "");
  const kind = answer.headers.get("content-type");
  const calls = sent.sort((a, b) => a.url.localeCompare(b.url));
  return { status: answer.status, kind, said: tidy.split("\n").filter(Boolean).map((line) => JSON.parse(line)), calls };
}
async function same(name, question) {
  const [ours, theirs] = [await ask(node, question), await ask(other, question)];
  assert.notEqual(ours.status, 429, name);
  assert.deepEqual(theirs, ours, name);
  // The order of the fields is what a model is asked for first, so that counts too.
  assert.deepEqual(theirs.calls.map(({ body }) => body), ours.calls.map(({ body }) => body), name);
  compared++;
  return ours;
}

const KEYS = { claude: "k-claude", gpt: "k-gpt", gemini: "k-gemini", deepseek: "k-deep", glm: "k-glm", other: "k-other" };
const typed = { url: `${at}/other/v1`, model: "m" };
const event = (one, name = "type") => `event: ${one[name] ?? "x"}\ndata: ${JSON.stringify(one)}\n\n`;
/** An answer of each maker around the same JSON. */
const speak = (text) => (request) => {
  const stream = (body) => ({ status: 200, headers: { "content-type": "text/event-stream" }, body });
  if (request.url.startsWith("/own")) return { status: 200, body: "Bún bò, 45.000đ" };
  if (request.url === "/v1/messages") return stream([
    { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_details: null, usage: { input_tokens: 50, output_tokens: 1, cache_read_input_tokens: 5, cache_creation_input_tokens: 9, cache_creation: { ephemeral_1h_input_tokens: 4, ephemeral_5m_input_tokens: 5 }, inference_geo: "us", iterations: null } } },
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } }, { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 1, delta: { type: "text_delta", text } }, { type: "content_block_stop", index: 1 },
    { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null, stop_details: null }, usage: { output_tokens: 70 } }, { type: "message_stop" },
  ].map((one) => event(one)).join(""));
  if (request.url === "/v1/responses") return stream([{ type: "response.output_text.delta", delta: text }, { type: "response.completed", response: { model: "gpt-x", status: "completed", output: [{ type: "message", content: [{ type: "output_text", text }] }], usage: { input_tokens: 90, output_tokens: 20, input_tokens_details: { cached_tokens: 30, cache_write_tokens: 40 } } } }].map((one) => event(one)).join(""));
  if (request.url.includes("/interactions")) return stream([{ event_type: "step.delta", index: 0, delta: { type: "text", text } }, { event_type: "interaction.completed", interaction: { id: "i", status: "completed", usage: { total_input_tokens: 90, total_cached_tokens: 30, total_output_tokens: 20, total_thought_tokens: 7 } } }].map((one) => event(one, "event_type")).join(""));
  const piece = (delta, more = {}) => `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: null, ...more }], ...(more.finish_reason ? { usage: { prompt_tokens: 90, completion_tokens: 20, prompt_cache_hit_tokens: 30 } } : {}) })}\n\n`;
  return stream(`${piece({ reasoning_content: "hm" })}${piece({ content: "<thi" })}${piece({ content: "nk>{no}</think>```json\n" })}${[...text].map((one) => piece({ content: one })).join("")}${piece({}, { finish_reason: "stop" })}data: [DONE]\n\n`);
};

const task = { id: "a.md", who: "gather", type: "table", title: "Giá", goal: "Đủ giá", doing: "Đếm", file: "a.md", brief: "Ghi giá", needs: [], reads: [{ name: "own", q: "phở & bún/ (1)" }, { name: "gone", q: "" }, { name: "nobody", q: "" }] };
const sources = [{ name: "own", url: `${at}/own?q={q}`, about: "Prices", header: "x-own", secret: "s3" }, { name: "gone", url: "ftp://x", about: "Nothing" }];
const base = { ask: "Làm thực đơn “quán bún”\nngày 5", lang: "vi", keys: KEYS, other: typed, names: { lead: "Bà Tư", gather: " Tí  Hon ", make1: "" }, sources };
const planned = { question: null, plan: "Hai phần", assumed: ["x"], careful: true, tasks: [
  { ...task, id: undefined, who: "make", tier: "haiku", reads: [{ name: "own", q: "a" }, { name: "?", q: "" }] },
  { ...task, id: undefined, who: "make", tier: "opus", reads: [], needs: ["a.md", "a.md", "z"] },
  { ...task, id: undefined, who: "gather", tier: "sonnet", file: "c.csv", reads: [], needs: ["2-a.md"] },
] };
/** Two people somebody added, and a few that are not good enough. */
const extra = [
  { id: "own1", name: " Mít <b>", kind: "make", body: "Dịch sang  tiếng Anh.\u202e\n Giữ nguyên số.", never: "Không đổi tên riêng. . ", row: 3 }, { id: "own1", name: "Hai", kind: "make", body: "x", never: "y", row: 3 },
  { id: "own2", name: "Na", kind: "analyse", body: `${"ắ".repeat(158)}😀😀`, never: "z".repeat(200), row: 15 }, { id: "own2", name: "", kind: "make", body: "x", never: "y", row: 3 }, { id: "lead", name: "Ma", kind: "make", body: "x", never: "y", row: 3 }, null, 5,
];
const STEPS = [
  ["plan with somebody new", { step: "plan", extra }, { ...planned, tasks: [...planned.tasks, { ...task, id: undefined, who: "own1", tier: "sonnet", file: "d.md", reads: [], needs: [] }] }],
  ["hear about somebody new", { step: "hear", text: "đổi món", extra, tasks: [{ ...task, who: "own2" }, { ...task, who: "own3" }] }, { kind: "change", task: "a.md", note: "Đổi" }],
  ["make by somebody new", { step: "make", tier: "sonnet", extra, task: { ...task, who: "own1", type: "text" } }, { title: "T", body: "B" }],
  ["check of somebody new", { step: "check", tier: "sonnet", extra, task: { ...task, who: "own2" }, output: { type: "table" }, wishes: [] }, { seen: "hết", problem: null }],
  ["plan", { step: "plan" }, planned], ["plan that may ask", { step: "plan", mayAsk: true }, { ...planned, question: "Mấy người?" }],
  ["nothing to plan", { step: "plan" }, { ...planned, tasks: [] }],
  ["hear", { step: "hear", text: "đổi món", tasks: [task], outputs: { "a.md": { type: "text", title: "t", body: "b" } } }, { kind: "change", task: "a.md", note: "Đổi" }],
  ["hear of nobody", { step: "hear", text: "?", tasks: [task], started: true }, { kind: "change", task: "b", note: "Ừ" }],
  ["hear a job", { step: "hear", text: "?", tasks: [] }, { kind: "split", task: null, note: "" }],
  ...["text", "table", "poster", "chart", "page"].map((type) => [`make ${type}`, { step: "make", tier: "sonnet", task: { ...task, type, who: "make2" }, inputs: { b: 1 } }, { text: { title: "T", body: "B" }, table: { title: "T", columns: ["a"], rows: [["1"]], note: "n" }, poster: { headline: "h", lines: ["l"], picture: "bun", background: "#ffffff" }, chart: { title: "T", labels: ["a"], series: [{ name: "s", values: [1, 2.5] }], note: "n" }, page: { title: "T", intro: "i", items: [{ name: "x", price: 3 }], button: "b", color: "#000000" } }[type]]),
  ["change", { step: "make", tier: "haiku", task: { ...task, who: "analyse" }, previous: { type: "table" }, note: "Sửa giá" }, { title: "T", columns: ["a"], rows: [["1"]], note: "n" }],
  ["check", { step: "check", tier: "sonnet", task, output: { type: "table" }, wishes: ["w"] }, { seen: "hết", problem: "Sai giá" }],
  ["merge", { step: "merge", parts: [{ file: "a.md", output: {} }], known: ["k"], assumed: [], note: "Thiếu" }, { title: "T", summary: "S", review: ["r"] }],
  ["final", { step: "final", parts: [], known: [], output: { type: "final" } }, { seen: "hết", problem: null }],
];
/** Word for word from Google. It talks of billing, and means calls. */
const LIMITED = (n) => `You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate-limits.\n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: ${n}, model: gemini-4-carbon\nPlease retry in 32.56s.`;
const NONE = "Rate limit exceeded for model gemini-4-carbon (limit: 0 input tokens per minute on Free Tier). Please upgrade your tier at https://aistudio.google.com/rate-limit.";
const failed = [];
const check = async (name, work) => { try { await work(); console.log(`ok   ${name}`); } catch (error) { failed.push(name); console.log(`FAIL ${name}\n ${error.message.slice(0, 3000)}`); } };

for (const name of Object.keys(KEYS)) await check(`${name}: every step`, async () => {
  for (const [what, body, said] of STEPS) {
    reply = speak(JSON.stringify(said));
    const { calls, said: lines } = await same(`${name} ${what}`, { body: { ...base, maker: name, ...body } });
    assert.ok(calls.some(({ method }) => method === "POST"), what);
    assert.ok(lines.at(-1).done || what === "nothing to plan", `${what}: ${JSON.stringify(lines.at(-1))}`);
  }
});
await check("what goes wrong is said in the same words", async () => {
  for (const name of Object.keys(KEYS)) for (const query of ["", "?lang=vi"]) for (const [status, message, code] of [[400, "Nope"], [400, "API key not valid"], [400, "blocked by safety"], [401, "x"], [402, "x"], [403, "x"], [404, "x"], [409, "x"], [422, "Nope"], [429, "x"], [429, "x", "1113"], [429, "You exceeded your quota", "insufficient_quota"], [400, "x", "1301"], [500, "x"], [529, "x"]]) {
    reply = () => ({ status, headers: { "retry-after": "7" }, body: JSON.stringify({ error: { message, code } }) });
    await same(`${name} ${status} ${message}`, { query, body: { ...base, maker: name, step: "merge" } });
  }
  // The real Google puts every error into a list.
  for (const [status, message] of [[400, "API key not valid. Please pass a valid API key."], [400, "Nope"], [400, "blocked by safety"], [403, "x"], [429, "You exceeded your quota"], [429, LIMITED(15)], [429, LIMITED(0)], [429, NONE], [429, "Please retry in 818.3ms."], [429, "Please retry in 5h12m3.5s."], [429, "Please retry in 1m30s."], [429, "limit: 0, model: x\nPlease retry in 9s."], [503, "High demand"], [500, "x"]]) {
    reply = () => ({ status, body: JSON.stringify([{ error: { code: status, message, status: "INVALID_ARGUMENT" } }]) });
    const { said } = await same(`gemini ${status} ${message} in a list`, { query: "", body: { ...base, maker: "gemini", step: "merge" } });
    assert.ok(!JSON.stringify(said).includes("httpMeta"), JSON.stringify(said));
    if (message.startsWith("API key")) assert.equal(said.at(-1).down, true);
    if (message === LIMITED(15)) assert.deepEqual([said.at(-1).again, said.at(-1).wait], [true, 33]);
    if (message === LIMITED(0) || message === NONE) assert.deepEqual([said.at(-1).again, said.at(-1).size], [undefined, true]);
  }
  for (const name of Object.keys(KEYS)) for (const text of ["", "no json", '{"a":']) {
    reply = speak(text);
    await same(`${name} says ${text}`, { body: { ...base, maker: name, step: "final" } });
  }
});
await check("what is ready, and what is refused", async () => {
  reply = (request) => ({ status: 200, body: JSON.stringify(/deepseek|glm|other/.test(request.url) ? { data: [{ id: "m" }, { id: "n" }] } : { id: "x", name: "models/x" }) });
  const json = { "content-type": "application/json" };
  await same("GET", { method: "GET", headers: {} });
  await same("GET in Vietnamese", { method: "GET", headers: {}, query: "?lang=vi" });
  await same("ready", { body: { step: "ready", keys: KEYS, other: typed } });
  await same("ready without that model", { body: { step: "ready", keys: KEYS, other: { ...typed, model: "z" } } });
  await same("ready without a model", { body: { step: "ready", other: { url: typed.url } } });
  const paper = { name: "thực đơn.pdf", url: "", about: "A file", text: "Phở 45.000đ" };
  reply = speak(JSON.stringify({ title: "T", body: "B" }));
  for (const from of [{}, { "x-real-ip": "1.2.3.4" }]) {
    const { calls, said } = await same("a file somebody added", { headers: { ...json, ...from }, body: { ...base, maker: "claude", step: "make", sources: [paper, sources[0]], task: { ...task, type: "text", reads: [{ name: paper.name, q: "" }] } } });
    assert.ok(calls.at(-1).body.includes("45.000đ") && said.some(({ step }) => step === "read thực đơn.pdf"));
  }
  reply = speak(JSON.stringify(planned));
  await same("a file that is too long", { body: { ...base, maker: "claude", step: "plan", sources: [{ ...paper, text: "a".repeat(40_001) }] } });
  reply = (request) => ({ status: 200, body: JSON.stringify(/deepseek|glm|other/.test(request.url) ? { data: [{ id: "m" }, { id: "n" }] } : { id: "x", name: "models/x" }) });
  await same("models", { body: { step: "models", other: typed } });
  await same("no models", { body: { step: "models" } });
  await same("source", { body: { step: "source", sources: [sources[0]] } });
  await same("a source that is none", { body: { step: "source", sources: [{ name: "x" }] } });
  await same("a source elsewhere", { body: { step: "source", sources: [sources[1]] }, query: "?lang=vi" });
  await same("from outside", { headers: { ...json, "x-real-ip": "1.2.3.4" }, body: { ...base, step: "ready" } });
  await same("another page", { headers: { ...json, origin: "http://evil.example" }, body: {} });
  await same("PUT", { method: "PUT", body: {} });
  await same("a form", { headers: { "content-type": "text/plain" }, body: "{}" });
  await same("not JSON", { body: "{" });
  await same("nothing asked", { body: { step: "plan", ask: " " } });
  await same("too much asked", { body: { step: "plan", ask: "ắ".repeat(2001) } });
  await same("no such part", { body: { ...base, step: "make", task: { ...task, who: "lead" } } });
  await same("somebody who is not there", { body: { ...base, step: "make", task: { ...task, who: "own1" }, extra: [{ ...extra[0], row: 4 }] } });
  await same("no such step", { body: { ...base, step: "dance", task: { ...task, reads: [] } } });
});
await check("no key at all", async () => {
  for (const name of Object.keys(KEYS)) await same(name, { body: { ask: "x", step: "final", maker: name } });
});
console.log(`${compared} questions compared`);
await vite.close();
process.exit(failed.length ? 1 : 0);
