#!/usr/bin/env node
/** Floor Six on your own computer: the page and its server in one small program, for `npx floor-six`. */
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { PATH, handle } from "./server";

const PAGE = fileURLToPath(new URL("./page", import.meta.url));
const FIRST_PORT = 4666;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };

try { process.loadEnvFile(".env.local"); } catch { /* no such file */ }

const server = createServer((request, response) => {
  const refuse = (status: number) => { response.writeHead(status, { "content-type": "text/plain" }).end(String(status)); };
  // Another website can point its own name at this computer. It must not get to use your keys.
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? "")) return refuse(403);
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  if (pathname === PATH) return void handle(request, response);
  let file: string;
  try { file = join(PAGE, decodeURIComponent(extname(pathname) ? pathname : `${pathname}/index.html`)); } catch { return refuse(400); }
  const type = TYPES[extname(file)];
  if (!file.startsWith(PAGE + sep) || !type) return refuse(404);
  readFile(file).then((body) => response.writeHead(200, { "content-type": type, "cache-control": "no-cache" }).end(body), () => refuse(404));
});

function open(address: string) {
  const [command, ...rest] = process.platform === "win32" ? ["explorer.exe", address] : process.platform === "darwin" ? ["open", address] : ["xdg-open", address];
  spawn(command, rest, { stdio: "ignore", detached: true }).on("error", () => { /* no browser here: the address is on the screen */ }).unref();
}

const wanted = Number(process.env.PORT) || 0;
let port = wanted || FIRST_PORT;
server.on("error", (error: NodeJS.ErrnoException) => {
  // Taken? The next one will do, unless you asked for this one.
  if (error.code === "EADDRINUSE" && !wanted && port < FIRST_PORT + 20) return void server.listen(++port, "127.0.0.1");
  console.error(error.message);
  process.exit(1);
});
server.on("listening", () => {
  const address = `http://localhost:${port}/`;
  console.log(`\n  Floor Six: ${address}\n  Paste your key on the page, under "Your API". Stop with Ctrl+C.\n`);
  if (!process.argv.includes("--no-open")) open(address);
});
server.listen(port, "127.0.0.1");
