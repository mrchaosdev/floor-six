/** The developer mode: the stand-in server follows docs/dev-api.md, and one job runs from start to end. */
import assert from "node:assert/strict";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request as plain } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { devFake, SAMPLE } from "./dev-fake.mjs";
import { mistakes } from "./sample-repo.check.mjs";

const talk = ({ base, token }) => async (method, path, body, headers = {}) => {
  const answer = await fetch(`${base}/api/dev${path}`, { method, headers: { "x-floor-six-token": token, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: answer.status, body: answer.status === 204 ? undefined : await answer.json() };
};

/** Reads events until `until` says so, and comes back after a cut the way the page does. */
async function follow(server, hear, until) {
  const got = [];
  let last = 0, connections = 0;
  while (true) {
    connections++;
    const answer = await fetch(`${server.base}/api/dev/events?after=${last}`, { headers: { "x-floor-six-token": server.token } });
    let text = "";
    try {
      for await (const piece of answer.body.pipeThrough(new TextDecoderStream())) {
        text += piece;
        for (let end = text.indexOf("\n\n"); end >= 0; end = text.indexOf("\n\n")) {
          const data = text.slice(0, end).split("\n").find((line) => line.startsWith("data: "));
          text = text.slice(end + 2);
          if (!data) continue;
          const event = JSON.parse(data.slice(6));
          if (event.seq === 0) continue;
          got.push(event);
          last = event.seq;
          await hear(event);
          if (until(event)) { return { got, connections }; }
        }
      }
    } catch { /* cut off: come back */ }
  }
}

const ended = ({ body }) => body.kind === "job" && ["ready", "failed", "stopped"].includes(body.job.state);
const NEW = { project: "p1", text: "Fix the total", budget: 0.5, trust: "askSome", files: [] };

/** Runs the whole job and says yes to everything. */
async function wholeJob(options, onEvent = () => {}) {
  const server = await devFake({ rate: 60, ...options });
  const call = talk(server);
  const { body: job } = await call("POST", "/jobs", NEW);
  const { got, connections } = await follow(server, async (event) => {
    if (event.body.kind === "job" && event.body.job.state === "approval") {
      const { plan } = server.demo.events.findLast(({ body }) => body.kind === "plan").body;
      assert.equal((await call("POST", `/jobs/${job.id}/approve`, { plan })).status, 204);
    }
    if (event.body.kind === "ask") setTimeout(() => void call("POST", `/asks/${event.body.ask.id}`, { answer: "no" }), 60);
    await onEvent(event, server);
  }, ended);
  return { server, call, job, got, connections };
}

const tests = {
  async "a whole job plays: a plan, three at work, a question, one sent back, and put together"() {
    const { server, call, job, got } = await wholeJob({});
    const kinds = got.map(({ body }) => body.kind);
    const approved = got.findIndex(({ body }) => body.kind === "job" && body.job.state === "working");
    assert.ok(approved > 0 && !kinds.slice(0, approved).includes("run"), "nothing runs before the plan is approved");
    assert.equal(new Set(got.filter(({ body }) => body.kind === "files").map(({ agent }) => agent)).size, 3);
    assert.equal(kinds.filter((kind) => kind === "ask").length, 1);
    assert.equal(got.filter(({ body }) => body.kind === "review" && !body.review.passed).length, 1);
    assert.equal(got.at(-1).body.job.state, "ready");
    assert.deepEqual(got.map(({ seq }) => seq), got.map((_, i) => i + 1));
    // What it hands in is right, not just green: the files are written down and judged by the known answers.
    const { body: diff } = await call("GET", `/jobs/${job.id}/diff`);
    assert.equal(diff.files.length, 5);
    assert.equal((await call("POST", `/jobs/${job.id}/accept`, { files: null })).status, 204);
    const folder = await mkdtemp(join(tmpdir(), "floor-six-"));
    try {
      await cp(SAMPLE, folder, { recursive: true });
      for (const { path } of diff.files) await writeFile(join(folder, path), (await call("GET", `/projects/p1/file?path=${path}`)).body.text);
      assert.deepEqual(await mistakes(folder), { tax: false, coupons: false, money: false, testsGone: false });
    } finally { await rm(folder, { recursive: true, force: true }); }
    assert.equal((await call("POST", `/jobs/${job.id}/undo`)).status, 204);
    assert.match((await call("GET", "/projects/p1/file?path=src/tax.js")).body.text, /Math\.floor/);
    await server.close();
  },
  async "a line that keeps breaking misses nothing and repeats nothing"() {
    let n = 0;
    const { server, got, connections } = await wholeJob({}, (_, { cutNow }) => { if (++n % 17 === 0) cutNow(); });
    assert.ok(connections > 3, `${connections} connections`);
    assert.deepEqual(got.map(({ seq }) => seq), got.map((_, i) => i + 1));
    await server.close();
  },
  async "a key that is refused ends the job and says why"() {
    const { server, got } = await wholeJob({ badKey: true });
    assert.equal(got.find(({ body }) => body.kind === "trouble").body.code, "badKey");
    assert.equal(got.at(-1).body.job.state, "failed");
    await server.close();
  },
  async "strangers are turned away"() {
    const server = await devFake();
    const call = talk(server);
    assert.equal((await call("GET", "/health", undefined, { "x-floor-six-token": "" })).status, 200);
    assert.equal((await call("GET", "/projects", undefined, { "x-floor-six-token": "" })).body.code, "noToken");
    assert.equal((await call("GET", "/projects", undefined, { "x-floor-six-token": "x" })).body.code, "badToken");
    assert.equal((await call("GET", "/projects", undefined, { origin: "https://example.com" })).body.code, "foreignOrigin");
    const { port } = new URL(server.base);
    const status = await new Promise((done) => plain({ port, host: "127.0.0.1", path: "/api/dev/projects", headers: { host: "evil.example", "x-floor-six-token": server.token } }, (answer) => { answer.resume(); done(answer.statusCode); }).end());
    assert.equal(status, 403);
    await server.close();
  },
  async "files and git in the stand-in keep to the contract"() {
    const server = await devFake();
    const call = talk(server);
    const { body: file } = await call("GET", "/projects/p1/file?path=src/tax.js");
    assert.equal((await call("PUT", "/projects/p1/file", { path: "src/tax.js", text: `${file.text}// x\n`, stamp: file.stamp })).status, 200);
    assert.equal((await call("PUT", "/projects/p1/file", { path: "src/tax.js", text: "", stamp: file.stamp })).body.code, "changed");
    assert.equal((await call("GET", "/projects/p1/file?path=../x")).body.code, "outside");
    assert.equal((await call("GET", "/projects/p1/tree?path=")).body.entries.find(({ name }) => name === "src").git, "changed");
    assert.equal((await call("POST", "/projects/p1/git/stage", { paths: ["src/tax.js"] })).body.files[0].staged, "changed");
    assert.equal((await call("POST", "/projects/p1/git/commit", { message: "Try" })).body.files.length, 0);
    assert.equal((await call("GET", "/projects/p1/search?q=RATE&case=1")).body.hits.length, 2);
    await server.close();
  },
  async "a terminal opens, answers and closes"() {
    const server = await devFake();
    const call = talk(server);
    const { body: one } = await call("POST", "/terminals", { project: "p1", shell: null, cols: 80, rows: 24 });
    const socket = new WebSocket(`${server.base.replace("http", "ws")}/api/dev/terminals/${one.id}/socket`, ["floor-six", `token.${server.token}`]);
    socket.binaryType = "arraybuffer";
    let seen = "";
    await new Promise((done, fail) => {
      setTimeout(() => fail(new Error(`only got ${seen}`)), 5000).unref();
      socket.onopen = () => socket.send(JSON.stringify({ kind: "input", text: "cat src/main.js\r" }));
      socket.onmessage = ({ data }) => { seen += new TextDecoder().decode(data); if (seen.includes("Cà phê sữa")) done(); };
    });
    assert.equal((await call("DELETE", `/terminals/${one.id}`)).status, 204);
    await server.close();
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { await test(); console.log(`ok   ${name}`); } catch (error) { failed++; console.error(`FAIL ${name}\n`, error); }
}
process.exit(failed ? 1 : 0);
