/**
 * Stands in for the Rust server while the page is made: the addresses of docs/dev-api.md, with one job played from a script.
 *   node test/dev-fake.mjs [--port 4778] [--page dist] [--rate 4] [--lang vi] [--bad-key] [--cut 5] [--big 50000] [--lines 100000]
 * --cut breaks the line of events every so many seconds. --big adds that many files to the project. --lines makes the first command print that much.
 */
import { createHash, randomBytes } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DemoServer } from "../src/dev/demo/server.ts";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
export const SAMPLE = fileURLToPath(new URL("./sample-repo", import.meta.url));

export async function sampleFiles(folder = SAMPLE) {
  const files = {};
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files[relative(folder, path).split(sep).join("/")] = (await readFile(path, "utf8")).replaceAll("\r\n", "\n");
  }
  return files;
}

/** One frame of a WebSocket, unmasked as a server sends it. */
const frame = (data, opcode) => {
  const body = Buffer.from(data);
  const head = body.length < 126 ? Buffer.from([0x80 | opcode, body.length]) : Buffer.from([0x80 | opcode, 126, body.length >> 8, body.length & 255]);
  return Buffer.concat([head, body]);
};
/** The frames in what a browser sent, and what is left over. */
function unframe(data) {
  const frames = [];
  while (data.length >= 6) {
    let size = data[1] & 127, at = 2;
    if (size === 126) { if (data.length < 8) break; size = data.readUInt16BE(2); at = 4; }
    if (data.length < at + 4 + size) break;
    const mask = data.subarray(at, at + 4);
    const body = Buffer.from(data.subarray(at + 4, at + 4 + size)).map((byte, i) => byte ^ mask[i % 4]);
    frames.push({ opcode: data[0] & 15, text: body.toString("utf8") });
    data = data.subarray(at + 4 + size);
  }
  return [frames, data];
}

/** Starts it and gives back where it is. `cutNow()` breaks every line of events once, `down(ms)` is a server nobody can reach for a while. */
export async function devFake({ port = 0, page = null, cut = 0, big = 0, many = 0, token = randomBytes(16).toString("hex"), ...options } = {}) {
  const files = options.files ?? await sampleFiles();
  for (let i = 0; i < big; i++) files[`many/${String(i % 200).padStart(3, "0")}/file-${i}.js`] = `export const n = ${i};\n`;
  const demo = new DemoServer({ ...options, files });
  let left = many;
  if (many) demo.listen(0, ({ agent, body }) => {
    if (body.kind !== "run" || body.run.state !== "running" || left !== many) return;
    const { id } = body.run;
    const print = () => {
      let text = "";
      for (let n = 0; n < 500 && left > 0; n++, left--) text += left % 9973 ? `\x1b[36mline ${many - left}\x1b[0m of a very long output\n` : `\x1b[31msrc/tax.js:${left % 5 + 1}:3: error: number ${many - left}\x1b[0m\n`;
      demo.say({ kind: "output", run: id, text }, agent);
      if (left > 0) setTimeout(print, 5);
    };
    setTimeout(print, 5);
  });
  const lines = new Set(), sockets = new Map();
  const refuse = (response, status, code, message) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ code, message, detail: null }));
  /** Why a request is turned away, as `[status, code]`, or nothing. */
  const guard = (request, given) => {
    const here = server.address().port;
    if (![`127.0.0.1:${here}`, `localhost:${here}`].includes(request.headers.host)) return [403, "foreignHost"];
    const { origin } = request.headers;
    if (origin && ![`http://127.0.0.1:${here}`, `http://localhost:${here}`].includes(origin)) return [403, "foreignOrigin"];
    return !given ? [401, "noToken"] : given === token ? null : [401, "badToken"];
  };

  let gone = false;
  const server = createServer(async (request, response) => {
    if (gone) return request.socket.destroy();
    const url = new URL(request.url, "http://127.0.0.1");
    if (!url.pathname.startsWith("/api/dev/")) {
      if (!page) return refuse(response, 404, "notFound", "No page is served.");
      const root = resolve(page), path = decodeURIComponent(url.pathname);
      let file = join(root, extname(path) ? path : `${path}/index.html`);
      if (!file.startsWith(root + sep) || !(await stat(file).catch(() => null))) file = join(root, "404.html");
      return response.writeHead(file.endsWith("404.html") ? 404 : 200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(await readFile(file));
    }
    const path = url.pathname.slice("/api/dev".length) + url.search;
    const no = guard(request, request.headers["x-floor-six-token"]);
    if (no && !(path === "/health" && no[0] === 401)) return refuse(response, ...no, "Turned away.");
    if (url.pathname === "/api/dev/events") {
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
      const stop = demo.listen(Number(url.searchParams.get("after")) || 0, (event) => response.write(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`));
      const beat = setInterval(() => response.write(":\n\n"), 15_000);
      lines.add(response);
      response.on("close", () => { stop(); clearInterval(beat); lines.delete(response); });
      return;
    }
    let body = "";
    for await (const piece of request.setEncoding("utf8")) body += piece;
    let given;
    try { given = body ? JSON.parse(body) : undefined; } catch { return refuse(response, 400, "badRequest", "The body is not JSON."); }
    const answer = demo.handle(request.method, path, given);
    if (request.method === "DELETE" && path.startsWith("/terminals/")) sockets.get(path.split("/")[2])?.end(frame(Buffer.from([3, 232]), 8));
    if (answer.body === undefined) response.writeHead(answer.status).end();
    else if (answer.status === 200 && url.pathname.endsWith("/search/live")) response.writeHead(200, { "content-type": "application/x-ndjson" }).end(answer.body.map((one) => `${JSON.stringify(one)}\n`).join(""));
    else response.writeHead(answer.status, { "content-type": "application/json" }).end(JSON.stringify(answer.body));
  });

  server.on("upgrade", (request, socket) => {
    const [, id] = request.url.match(/^\/api\/dev\/terminals\/([^/]+)\/socket$/) ?? [];
    const spoken = (request.headers["sec-websocket-protocol"] ?? "").split(",").map((one) => one.trim());
    const no = guard(request, spoken.find((one) => one.startsWith("token."))?.slice(6));
    const known = demo.handle("GET", "/terminals").body.some((one) => one.id === id);
    if (no || !known) return socket.end(`HTTP/1.1 ${no ? no[0] : 404} No\r\nconnection: close\r\n\r\n`);
    const accept = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${accept}\r\nsec-websocket-protocol: floor-six\r\n\r\n`);
    sockets.set(id, socket);
    const print = (text) => socket.write(frame(text.replaceAll("\n", "\r\n"), 2));
    const PROMPT = "\x1b[33mcorner-shop\x1b[0m $ ";
    let line = "", rest = Buffer.alloc(0);
    print(PROMPT);
    socket.on("data", (data) => {
      const [frames, left] = unframe(Buffer.concat([rest, data]));
      rest = left;
      for (const { opcode, text } of frames) {
        if (opcode === 8) return socket.end(frame("", 8));
        if (opcode !== 1) continue;
        const said = JSON.parse(text);
        if (said.kind !== "input") continue;
        for (const letter of said.text) {
          if (letter === "\r") { const out = demo.shell(line); print(`\n${out}${out ? "\n" : ""}${PROMPT}`); line = ""; }
          else if (letter === "\x7f") { if (line) { line = [...line].slice(0, -1).join(""); print("\b \b"); } }
          else if (letter >= " ") { line += letter; print(letter); }
        }
      }
    });
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(id));
  });

  const cutNow = () => { for (const response of lines) response.destroy(); };
  const down = (ms) => { gone = true; cutNow(); return new Promise((back) => setTimeout(() => { gone = false; back(); }, ms)); };
  const cutting = cut ? setInterval(cutNow, cut * 1000) : undefined;
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const close = () => { clearInterval(cutting); demo.close(); cutNow(); for (const socket of sockets.values()) socket.destroy(); return new Promise((done) => server.close(done)); };
  return { base, token, demo, cutNow, down, close, address: `${base}/?dev=1#token=${token}` };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const flag = (name, usual) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? usual : process.argv[at + 1]; };
  const { address } = await devFake({ port: Number(flag("port", 4778)), page: flag("page", "dist"), rate: Number(flag("rate", 1)), lang: flag("lang", "en"), cut: Number(flag("cut", 0)), big: Number(flag("big", 0)), many: Number(flag("lines", 0)), badKey: process.argv.includes("--bad-key"), token: flag("token", undefined) });
  console.log(address);
}
