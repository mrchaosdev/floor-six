/** The office of the program of 3AM, for the tests: `cargo build -p floor-server --example office` makes it. */
import { spawn } from "node:child_process";
import { request as ask } from "node:http";

/** Starts it and gives back its port. It ends with the tests. */
export async function startOffice(program) {
  const child = spawn(program, { stdio: ["ignore", "pipe", "inherit"] });
  process.on("exit", () => child.kill());
  child.unref();
  child.stdout.unref();
  return new Promise((done, fail) => {
    child.on("error", fail);
    child.on("exit", (code) => fail(new Error(`The office ended with ${code}.`)));
    child.stdout.once("data", (port) => done(Number(port)));
  });
}

/** Hands a request over, together with the settings of this moment and who asks. */
export function passOn(port, caller, request, response) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => /^(FLOOR_SIX_|ANTHROPIC_|OPENAI_|GOOGLE_|GEMINI_|DEEPSEEK_|ZAI_)/.test(name)));
  const there = ask({ host: "127.0.0.1", port, path: request.url, method: request.method, headers: { ...request.headers, "x-test-env": JSON.stringify(env), "x-test-caller": caller } }, (answer) => {
    response.writeHead(answer.statusCode, answer.headers);
    answer.pipe(response);
    answer.on("error", () => response.destroy());
  });
  there.on("error", () => response.destroy());
  response.on("close", () => there.destroy());
  request.pipe(there);
}
