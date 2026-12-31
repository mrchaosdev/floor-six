/** The developer mode: the stand-in server follows docs/dev-api.md, and one job runs from start to end. */
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { access, chmod, cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DemoServer } from "../src/dev/demo/server.ts";
import { SHOP } from "../src/dev/demo/shop.ts";
import { demoLink, demoShell, httpLink } from "../src/dev/client.ts";
import { Lines } from "../src/dev/ansi.ts";
import { freeKey, keyName } from "../src/dev/keys.ts";
import { isConnected, modelOf } from "../src/dev/makers.ts";
import { placeOf } from "../src/dev/notes.ts";
import { problemsIn } from "../src/dev/problems.ts";
import { inText, replaced } from "../src/dev/replace.ts";
import { HATS, HAT_ART, PLAIN, SHIRTS, cleanClothes, dressed, dye, hatBits, outfitOf } from "../src/dev/clothes.ts";
import { CLIP, PLAYS, momentOf } from "../src/dev/clip.ts";
import { DevStore, NOTHING, fold } from "../src/dev/store.ts";
import { USUAL, clean, fileOf, fromFile } from "../src/dev/settings.ts";
import { STILL_ASKED, addRule, canBeRule } from "../src/dev/rules.ts";
import { withLines } from "../src/dev/inline.ts";
import { isWhole, projectAt } from "../src/dev/address.ts";
import { iconOf } from "../src/dev/icons.ts";
import { fixOf, fixOfTrouble } from "../src/dev/fix.ts";
import { bragOf, dayOf } from "../src/dev/brag.ts";
import { filmOf, linesAt, until } from "../src/dev/film.ts";
import { isLit, moonOf } from "../src/scene/moon.ts";
import { guessOf } from "../src/dev/estimate.ts";
import { GUIDE, guideOf } from "../src/dev/guide.ts";
import { lineFor, stageOf } from "../src/dev/stage.ts";
import { plain, recordOf, tick } from "../src/dev/record.ts";
import { mentionAt, offered } from "../src/dev/mention.ts";
import { RECIPES, gapIn } from "../src/content/dev-recipes.ts";
import { Docs } from "../src/dev/docs.ts";
import { EMPTY, closeTab, dropTabs, openBeside, openTab, readLayout, renameTabs, split } from "../src/dev/tabs.ts";
import { isTest, testsIn } from "../src/dev/tests.ts";
import { TreeModel } from "../src/dev/tree.ts";
import { between, report } from "../eval/report.mjs";
import { CodeDesk, wordAt } from "../src/dev/code.ts";
import { whichSource } from "../build/busybox.mjs";
import { icon, taken } from "../build/windows.mjs";
import { devFake, sampleFiles, SAMPLE } from "./dev-fake.mjs";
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

/** Waits until the state of a page is what `until` asks for. */
const sees = (store, until, limit = 60_000) => new Promise((done, fail) => {
  const timer = setTimeout(() => { stop(); fail(new Error(`never came: ${JSON.stringify(store.get().line)}, ${store.get().data.last}`)); }, limit);
  const look = () => { if (until(store.get())) { clearTimeout(timer); stop(); done(store.get().data); } };
  const stop = store.subscribe(look);
  look();
});
/** Gives a job to the team from a page, and says yes to everything. */
async function playIn(store) {
  store.open();
  await sees(store, ({ line }) => line.state === "on");
  const job = await store.link.call("POST", "/jobs", NEW);
  const asked = await sees(store, ({ data }) => data.jobs[0]?.job.state === "approval");
  await store.link.call("POST", `/jobs/${job.id}/approve`, { plan: asked.jobs[0].plan });
  return job;
}
const quick = { pauses: [20, 40, 80] };
/** How long the server is away. `DOWN=30000 node test/dev.mjs` takes the time a real break takes. */
const DOWN = Number(process.env.DOWN ?? 1500);

const tests = {
  async "a page that was cut off for a while ends up the same as one that never was"() {
    const server = await devFake({ rate: 25 });
    const cut = new DevStore(httpLink(server.base, server.token), DOWN < 5000 ? quick : {});
    const never = new DevStore(demoLink(server.demo));
    never.open();
    await playIn(cut);
    await sees(cut, ({ data }) => data.jobs[0].runs.length > 0);
    const back = server.down(DOWN);
    await sees(cut, ({ line }) => line.state === "off");
    const { data } = await new Promise((go) => { void sees(never, ({ data }) => data.jobs[0].asks.length > 0).then(() => go(never.get())); });
    const behind = cut.get().data.last;
    assert.ok(behind < data.last, "the job went on without the page");
    await back;
    await sees(cut, ({ data }) => data.jobs[0].asks.length > 0);
    await cut.link.call("POST", `/asks/${cut.get().data.jobs[0].asks[0].id}`, { answer: "no" });
    const ready = ({ data }) => data.jobs[0].job.state === "ready";
    assert.deepEqual(await sees(cut, ready), await sees(never, ready));
    assert.deepEqual(cut.get().data, server.demo.events.reduce(fold, { ...NOTHING, run: server.demo.run }));
    assert.deepEqual(cut.get().data.jobs[0].agents.map(({ state }) => state), ["done", "done", "done", "done", "done"]);
    cut.close(); never.close();
    await server.close();
  },
  async "a page forgets everything when the server was started again"() {
    const [first, second] = [await devFake({ rate: 60 }), await devFake({ rate: 60 })];
    let base = first;
    const link = { ...httpLink(first.base, first.token), events: (...all) => httpLink(base.base, base.token).events(...all) };
    const store = new DevStore(link, quick);
    let stale = 0;
    store.hear(({ body }) => { if (body.kind === "disk" && body.all) stale++; });
    await playIn(store);
    base = second;
    second.demo.handle("POST", "/projects", { path: "/demo" });
    first.cutNow();
    const data = await sees(store, ({ data }) => data.run === second.demo.run && data.last === 1);
    assert.deepEqual([data.jobs.length, data.projects.length, stale], [0, 1, 1]);
    store.close();
    await first.close(); await second.close();
  },
  async "a wrong token is not tried again and again"() {
    const server = await devFake();
    const store = new DevStore(httpLink(server.base, "wrong"), quick);
    store.open();
    await sees(store, ({ line }) => line.state === "no" && line.error.code === "badToken");
    store.close();
    await server.close();
  },
  async "the demo in the page answers like the server, and its shell takes a line"() {
    const link = demoLink(new DemoServer({ files: await sampleFiles() }));
    await assert.rejects(link.call("GET", "/projects/p1/file?path=nowhere.js"), ({ code }) => code === "notFound");
    let seen = "";
    const shell = demoShell((line) => `<${line}>`, (text) => { seen += text; });
    shell.hear("tiếng việx\x7ft\r");
    assert.match(seen, /<tiếng việt>/);
    shell.hear("\x1b[A\r");
    assert.equal(seen.match(/<tiếng việt>/g).length, 2);
  },
  async "the team of the demo can change, is kept, and refuses what cannot work"() {
    let text = null;
    const files = await sampleFiles(), kept = { read: () => text, write: (next) => { text = next; } };
    const link = demoLink(new DemoServer({ files, kept }));
    const { mates, skills } = await link.call("GET", "/crew");
    const small = { id: "small", name: "Small", about: "", text: "Change little.", from: "own" };
    const next = { mates: [...mates.map((mate) => (mate.id === "teo" ? { ...mate, model: "claude-haiku-5-5", skills: ["small"] } : mate)), { ...mates[1], id: "moi-1", name: "Mít" }], skills: [...skills, small] };
    await link.call("PUT", "/crew", next);
    for (const bad of [{ ...next, mates: next.mates.slice(1) }, { ...next, skills: [] }, { ...next, mates: next.mates.map((mate) => ({ ...mate, model: "nothing" })) }]) await assert.rejects(link.call("PUT", "/crew", bad), ({ code }) => code === "badRequest");
    const again = await demoLink(new DemoServer({ files, kept })).call("GET", "/crew");
    assert.deepEqual([again.mates.length, again.mates.find(({ id }) => id === "teo").skills, again.skills], [6, ["small"], [small]]);
    text = "{ broken";
    assert.equal((await demoLink(new DemoServer({ files, kept })).call("GET", "/crew")).mates.length, 5);
  },
  async "the demo asks no real model, knows today's prices, and a typed price is whole or nothing"() {
    const link = demoLink(new DemoServer({ files: await sampleFiles() }));
    const makers = await link.call("GET", "/makers");
    assert.ok(makers.script && isConnected(makers) && !isConnected({ ...makers, script: false }));
    await assert.rejects(link.call("PUT", "/makers/claude", { key: "not-a-real-key", keep: false }), ({ code }) => code === "notAllowed");
    const list = await readFile(new URL("../src/team/cost.ts", import.meta.url), "utf8");
    for (const { name, price } of (await link.call("GET", "/crew")).models) { const [, ...rate] = new RegExp(`"${name}": (?:\\{ \\.\\.\\.)?rate\\(([\\d.]+), ([\\d.]+), ([\\d.]+)\\)`).exec(list); assert.deepEqual(rate.map(Number), [price.input, price.output, price.cached], name); }
    const of = (input, output, cached) => modelOf({ name: "m", input, output, cached });
    assert.deepEqual([of("1,5", "4", ""), of("0", "0", "0"), of("", "", ""), of("1", "", ""), of("1.2.3", "4", "")], [{ name: "m", price: { input: 1.5, output: 4, cached: 1.5 } }, { name: "m", price: { input: 0, output: 0, cached: 0 } }, { name: "m", price: null }, null, null]);
  },
  async "whoever was sent home does not come back for the recording when somebody new can play them"() {
    const demo = new DemoServer({ files: await sampleFiles(), rate: 1000 }), link = demoLink(demo);
    const { mates, skills } = await link.call("GET", "/crew");
    await link.call("PUT", "/crew", { skills, mates: [...mates.filter(({ id }) => id !== "teo"), { ...mates[1], id: "moi-1", name: "Mít" }] });
    const until = async (state) => { for (let n = 0; n < 500; n++) { if (demo.events.findLast(({ body }) => body.kind === "job")?.body.job.state === state) return; await new Promise((done) => setTimeout(done, 10)); } assert.fail(state); };
    await link.call("POST", "/jobs", { project: "p1", text: "x", budget: null, trust: "askSome", files: [] });
    await until("approval");
    await link.call("POST", "/jobs/j1/approve", { plan: demo.events.findLast(({ body }) => body.kind === "plan").body.plan });
    for (let n = 0; n < 500 && !demo.events.some(({ body }) => body.kind === "ask"); n++) await new Promise((done) => setTimeout(done, 10));
    const { agent, body: { ask } } = demo.events.find(({ body }) => body.kind === "ask");
    assert.equal(agent, "moi-1");
    await link.call("POST", `/asks/${ask.id}`, { answer: "no" });
    await until("ready");
    assert.ok(!demo.events.some((event) => JSON.stringify(event).includes('"teo"')));
    assert.ok((await link.call("GET", "/jobs/j1/diff?agent=moi-1")).files.length);
  },
  async "a file somebody else changed is never written over without asking"() {
    const demo = new DemoServer({ files: await sampleFiles() });
    const link = demoLink(demo);
    const docs = new Docs(link, "p1");
    const path = "src/tax.js";
    const elsewhere = async (change) => { const { text, stamp } = await link.call("GET", `/projects/p1/file?path=${path}`); await link.call("PUT", "/projects/p1/file", { path, text: change(text), stamp }); };
    const onDisk = async () => (await link.call("GET", `/projects/p1/file?path=${path}`)).text;
    await docs.open(path);
    docs.edited(path, true, () => "mine\n");
    await elsewhere((text) => `${text}// theirs\n`);
    assert.equal(await docs.save(path), false);
    assert.match(docs.get(path).clash.text, /theirs/);
    assert.equal(await docs.save(path), false, "nor when you press it again");
    assert.match(await onDisk(), /theirs/);
    assert.equal(await docs.keepMine(path), true);
    assert.equal(await onDisk(), "mine\n");
    assert.deepEqual([docs.get(path).dirty, docs.get(path).clash], [false, null]);
    // Without anything unsaved it simply follows the disk.
    await elsewhere(() => "newer\n");
    docs.hear({ seq: 1, at: 0, job: null, agent: null, body: { kind: "disk", project: "p1", paths: [path], all: false } });
    await new Promise((go) => setTimeout(go, 20));
    assert.equal(docs.get(path).text, "newer\n");
  },
  async "tabs stay where they belong when files move, go away or come back after a reload"() {
    let tabs = ["file:a/x.js", "file:a/y.js", "plan"].reduce((all, id) => openTab(all, id), EMPTY);
    assert.deepEqual(tabs.groups[0], { tabs: ["file:a/x.js", "file:a/y.js", "plan"], at: "plan" });
    tabs = openTab(split(tabs), "file:a/x.js", { group: 1 });
    tabs = renameTabs(tabs, "a", "b/c");
    assert.deepEqual(tabs.groups.map(({ at }) => at), ["plan", "file:b/c/x.js"]);
    assert.deepEqual(readLayout(JSON.stringify(tabs)), tabs);
    assert.deepEqual(dropTabs(tabs, (id) => id.startsWith("file:b/")).groups, [{ tabs: ["plan"], at: "plan" }, { tabs: ["plan"], at: "plan" }]);
    tabs = closeTab(closeTab(tabs, 1, "file:b/c/x.js"), 1, "plan");
    assert.equal(tabs.groups.length, 1, "an empty half closes");
    for (const broken of [null, "", "{}", "[1]", '{"groups":[{"tabs":[3],"at":3}],"on":9}']) assert.equal(readLayout(broken), null);
  },
  async "a tab opens in the other half, and makes one when there is none"() {
    const one = openTab(EMPTY, "file:a.md"), two = openBeside(one, "preview:a.md");
    assert.deepEqual([two.groups.map(({ at }) => at), two.on], [["file:a.md", "preview:a.md"], 0]);
    assert.equal(openBeside(two, "preview:a.md").groups.length, 2);
  },
  async "a note stays with its line when the file changes"() {
    const lines = (...all) => all.map((text, n) => ({ text, line: n + 1 }));
    const note = { line: 2, quote: "  return a;" };
    assert.equal(placeOf(note, lines("f() {", "  return a;", "}")), 2);
    assert.equal(placeOf(note, lines("// new", "// new", "f() {", "  return a;", "}")), 4);
    assert.equal(placeOf(note, lines("f() {", "    return a;", "}")), 2, "only moved in");
    assert.equal(placeOf(note, lines("  return a;", "x", "y", "  return a;")), 1, "the nearest one");
    assert.equal(placeOf(note, lines("f() {", "  return b;", "}")), null);
  },
  async "100,000 lines are read piece by piece, with colours that go on over lines"() {
    let text = "", read = null;
    const start = performance.now();
    for (let n = 0; n < 200; n++) { const before = text; text += Array.from({ length: 500 }, (_, i) => `line ${n * 500 + i}${i === 7 ? " error: no" : ""}\n`).join(""); read = Lines.of(text, read, before); }
    assert.ok(performance.now() - start < 3000);
    assert.deepEqual([read.count, read.bad.length], [100_000, 200]);
    const look = new Lines().add("\x1b[31mred\nstill").add(" red\x1b[0m\nplain\n10%\r100%\n0 errors\n");
    assert.deepEqual(look.lines.slice(2), ["plain", "100%", "0 errors", ""]);
    assert.equal(look.pieces(1)[0].color, look.pieces(0)[0].color);
    assert.equal(look.pieces(2)[0].color, undefined);
    assert.equal(look.bad.length, 0);
  },
  async "errors are found in what tests, type checks and lints print"() {
    const found = problemsIn([
      "src/a.ts(3,5): error TS2322: Not a number.", "\x1b[31msrc/b.c:7:2: warning: unused\x1b[0m",
      "error[E0308]: mismatched types", " --> src/main.rs:4:9", "",
      "C:/x/src/c.js", "  3:5  error  'q' is not defined  no-undef", "",
      "✖ adds tax (1.2ms)", "    at TestContext.<anonymous> (file:///C:/x/test/tax.test.js:9:10)", "see http://localhost:5173/ and note: 12:30",
    ].join("\n"));
    assert.deepEqual(found.map(({ path, line, level }) => [path, line, level]), [["src/a.ts", 3, "error"], ["src/b.c", 7, "warning"], ["src/main.rs", 4, "error"], ["C:/x/src/c.js", 3, "error"], ["C:/x/test/tax.test.js", 9, "error"]]);
  },
  async "the demo prints for its tests what they really print, before and after the repair"() {
    const demo = new DemoServer({ files: await sampleFiles() });
    const really = await new Promise((done) => execFile(process.execPath, ["--test", "--test-reporter=spec"], { cwd: SAMPLE, env: { ...process.env, NODE_TEST_CONTEXT: undefined } }, (_, out) => done(out)));
    const known = (text) => testsIn(text).map(({ name, passed, got, line }) => [name, passed, got?.join() ?? "", line ?? 0].join("|")).sort();
    assert.deepEqual(known(demo.shell("npm test")), known(really));
    assert.deepEqual(problemsIn(demo.shell("npm test")).map(({ path, line }) => [path, line]), [["demo/corner-shop/test/tax.test.js", 10]]);
    const write = (path, change) => { const { body } = demo.handle("GET", `/projects/p1/file?path=${path}`); demo.handle("PUT", "/projects/p1/file", { path, stamp: body.stamp, text: change(body.text) }); };
    write("src/tax.js", (text) => text.replace("Math.floor", "Math.round"));
    assert.ok(testsIn(demo.shell("npm test")).every(({ passed }) => passed));
    write("src/tax.js", () => "export const taxOf = () => 115;\n");
    assert.equal(testsIn(demo.shell("npm test")).length, 0, "nobody has run this one, so it says nothing about it");
  },
  async "tests are found in what other tools print"() {
    const found = testsIn(["test money::rounds ... ok", "test money::adds ... FAILED", "ok 1 - adds up", "not ok 2 - takes off", "tests/a_test.py::test_x PASSED  [ 50%]", "--- FAIL: TestSum (0.00s)", " \x1b[32m✓\x1b[0m writes (3 ms)"].join("\n"));
    assert.deepEqual(Object.fromEntries(found.map(({ name, passed }) => [name, passed])), { "money::rounds": true, "money::adds": false, "adds up": true, "takes off": false, "tests/a_test.py::test_x": true, TestSum: false, writes: true });
    assert.deepEqual(["test/a.js", "src/a.test.ts", "a_test.go", "tests/x.py", "src/latest.js", "contest/a.js"].map(isTest), [true, true, true, true, false, false]);
  },
  async "words are replaced only where they were found"() {
    const how = { q: "(\\w+)Tax", into: "$1Duty", regex: true, case: true };
    const hits = [{ path: "a", line: 1, column: 1, length: 5, text: "myTax + ourTax" }, { path: "a", line: 1, column: 9, length: 6, text: "myTax + ourTax" }];
    assert.equal(inText("myTax + ourTax\r\nend", hits, how), "myDuty + ourDuty\r\nend");
    assert.equal(inText("something else", hits, how), null);
    assert.equal(replaced("Tax", { ...how, regex: false }), "$1Duty");
  },
  async "keys of the browser and of typing cannot be taken"() {
    const pressed = (code, key, more) => keyName({ code, key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more });
    assert.equal(pressed("KeyK", "k", { ctrlKey: true }), "Ctrl+K");
    assert.equal(pressed("KeyF", "F", { metaKey: true, shiftKey: true }), "Ctrl+Shift+F");
    assert.equal(pressed("ControlLeft", "Control", { ctrlKey: true }), null);
    for (const name of ["Ctrl+T", "Ctrl+W", "F5", "F12", "Ctrl+C", "A", "Shift+A", "Enter"]) assert.equal(freeKey(name), false, name);
    for (const name of ["Ctrl+K", "F4", "F8", "F9", "Ctrl+Shift+F", "Ctrl+`"]) assert.equal(freeKey(name), true, name);
  },
  async "the limit for a day can be set and taken away"() {
    const { server, call } = await wholeJob({});
    for (const usd of [2, null]) { assert.equal((await call("PUT", "/limit", { usd })).status, 204); assert.equal((await call("GET", "/limit")).body.usd, usd); }
    assert.equal((await call("PUT", "/limit", { usd: 0 })).status, 400);
    await server.close();
  },
  async "settings from an old visit or a file are only taken over where they make sense"() {
    assert.deepEqual(clean({}), USUAL);
    assert.deepEqual(clean(null), USUAL);
    assert.deepEqual(clean({ tone: "pink", trust: "all", text: 900, code: "13", budget: -1, whip: 1, tab: 4, sound: "yes", shell: 5, news: "all", keys: { palette: "Ctrl+T", nobody: "F4" }, more: 1 }), USUAL);
    const mine = { ...USUAL, tone: "black", text: 15, budget: null, whip: 0, tab: "4", saves: "soon", shell: "Git Bash", news: ["ask"], fun: false, people: false, keys: { palette: "F9" } };
    assert.deepEqual(fromFile(fileOf(mine)), mine);
    for (const other of ["", "[]", "null", "{}", JSON.stringify(mine)]) assert.equal(fromFile(other), null, other);
  },
  async "the record of a job is Markdown that calls nobody and closes nothing"() {
    assert.equal(plain("a_b *c* <d>\n@team fixes #12 `x`"), "a\\_b \\*c\\* \\<d\\> @\u200bteam fixes #\u200b12 \\`x\\`");
    assert.equal(tick("echo `x`"), "`` echo `x` ``");
    assert.equal(tick("a\nb"), "`a ⏎ b`");
    const say = { plan: "Plan", result: "Result", changes: "Changes", tests: "Tests", back: "Back", notes: "Notes", asked: "Asked", yes: "yes", no: "no", done: "Done when", round: (n) => `check ${n}`, more: (n) => `${n} more`, cost: (usd) => `Cost ${usd}.`, unknown: "Unknown.", states: { ready: "Ready", passed: "passed", failed: "failed" } };
    const spend = { input: 0, cached: 0, output: 0, usd: 0.25 };
    const book = {
      job: { id: "j1", project: "p1", text: "Fix the total\nIt is wrong", state: "ready", trust: "askSome", budget: null, spend, created: 0 },
      plan: { version: 1, why: "Small.", parts: [{ id: "tax", title: "Round", brief: "Round it.", agent: "teo", files: [], after: [], done: "green", estimate: null }] },
      agents: [], steps: {}, merges: [], checkpoints: [], troubles: [], log: [], summary: { version: 1, text: "All good." },
      files: { teo: { version: 1, files: [{ path: "src/a.js", mark: "changed", added: 2, removed: 1 }] }, tun: { version: 1, files: [{ path: "src/a.js", mark: "changed", added: 1, removed: 0 }] } },
      runs: [{ command: "npm test", test: true, state: "failed" }, { command: "npm test", test: true, state: "passed" }, { command: "ls", test: false, state: "passed" }],
      reviews: [{ part: "tax", round: 1, passed: false, notes: [{ path: "src/a.js", line: 3, text: "Cuts off." }] }, { part: "tax", round: 2, passed: true, notes: [] }],
      notes: [], asks: [{ command: "node a.js", answer: "job" }, { command: "curl x", answer: "no" }, { command: "open", answer: null }],
    };
    const text = recordOf(book, say, (id) => id, (usd) => `$${usd}`);
    for (const line of ["# Fix the total", "> It is wrong", "Ready. Cost $0.25.", "1. **Round** (teo): Round it. Done when: green", "- `src/a.js` +3 −1", "`npm test`: passed", "- **Round**, check 1", "  - `src/a.js:3` Cuts off.", "- `node a.js`: yes", "- `curl x`: no"]) assert.ok(text.includes(line), `${line}\n---\n${text}`);
    assert.ok(!/open|co-authored|generated/i.test(text) && !text.includes("## Notes"));
  },
  async "an @ is a file only where a word begins"() {
    assert.deepEqual(mentionAt("Fix @car", 8), { from: 4, name: "car" });
    assert.deepEqual(mentionAt("@", 1), { from: 0, name: "" });
    assert.deepEqual(mentionAt("Fix @src/cart.js now", 9), { from: 4, name: "src/" });
    for (const [text, at] of [["an@home.vn", 10], ["Fix @cart now", 13], ["Fix it", 6], ["@a", 0]]) assert.equal(mentionAt(text, at), null, text);
    const found = { paths: ["src/cart.js", "test/cart.test.js"], folders: ["src", "test"] };
    assert.deepEqual(offered("cart", found), ["src/cart.js", "test/cart.test.js", "src/", "test/"], "files first");
    assert.deepEqual(offered("src/", found).slice(0, 2), ["src/", "src/cart.js"], "a folder that was typed in full comes first");
    assert.equal(offered("", { paths: Array(100).fill("a.js"), folders: ["src"] }).at(-1), "src/", "folders are never crowded out");
  },
  async "every ready-made job has a part for the person, in both languages"() {
    assert.equal(RECIPES.vi.length, RECIPES.en.length);
    for (const { name, text } of [...RECIPES.vi, ...RECIPES.en]) assert.ok(gapIn(text) && text.split("‹").length === 2, name);
    assert.equal(gapIn("nothing"), null);
    const own = { name: "Mine", text: "Do it" };
    assert.deepEqual(clean({ recipes: [own, null, { name: "x" }, { name: " ", text: "y" }, { ...own, more: 1 }] }).recipes, [own, own]);
  },
  async "a command can become a rule, unless it would never fit again"() {
    for (const command of ["npm install left-pad", "npx eslint src/a.js --fix", "git fetch"]) assert.equal(canBeRule(command), true, command);
    for (const command of ["", "a && b", "a | b", "echo \"x\"", "./run.sh", "echo $HOME", "a\nb", "rm *", "a  b", " a"]) assert.equal(canBeRule(command), false, command);
    // The page knows them by their words.
    const policy = await readFile(new URL("../server/crates/floor-tools/src/policy.rs", import.meta.url), "utf8");
    for (const words of STILL_ASKED) assert.ok(policy.includes(words), words);
    const server = new DemoServer({ files: await sampleFiles() }), link = demoLink(server);
    for (let n = 0; n < 2; n++) await addRule(link, "p1", "run", "npm install left-pad");
    await addRule(link, "p1", "never", "docker");
    const { run, never } = await link.call("GET", "/projects/p1/rules");
    assert.deepEqual([run, never], [["npm install left-pad"], ["docker"]]);
    server.close();
  },
  async "rules of a project and the pace of the team can be set"() {
    const { server, call } = await wholeJob({});
    const rules = { test: " node --test ", run: ["npm run lint", "", " npm run lint "], ask: [], never: ["docker"], show: [] };
    assert.equal((await call("PUT", "/projects/p1/rules", rules)).status, 204);
    assert.deepEqual((await call("GET", "/projects/p1/rules")).body, { test: "node --test", found: "npm test", run: ["npm run lint"], ask: [], never: ["docker"], show: [] });
    assert.equal((await call("GET", "/projects")).body[0].test, "node --test");
    assert.equal((await call("PUT", "/projects/p1/rules", { ...rules, show: ["../.env"] })).status, 403);
    assert.equal((await call("PUT", "/pace", { agents: 0, jobs: 3 })).status, 400);
    assert.equal((await call("PUT", "/pace", { agents: 1, jobs: 2 })).status, 204);
    assert.deepEqual((await call("GET", "/pace")).body, { agents: 1, jobs: 2 });
    await server.close();
  },
  async "the changes of an earlier job can still be read"() {
    const { server, call, job } = await wholeJob({});
    const before = (await call("GET", `/jobs/${job.id}/diff`)).body;
    await call("POST", `/jobs/${job.id}/accept`, { files: null });
    await call("POST", "/jobs", { project: "p1", text: "again", files: [], trust: "askSome", budget: 1 });
    assert.deepEqual((await call("GET", `/jobs/${job.id}/diff`)).body, before);
    assert.ok((await call("GET", `/jobs/${job.id}/diff?agent=tun`)).body.files.length < before.files.length);
    // The mistake is back, so the demo can play once more and has something to repair again.
    assert.match((await call("GET", "/projects/p1/file?path=src/tax.js")).body.text, /Math\.floor/);
    await server.close();
  },
  async "taking a result out leaves alone what you did since"() {
    const { server, call, job } = await wholeJob({});
    const read = async (path) => (await call("GET", `/projects/p1/file?path=${path}`)).body;
    const write = async (path, text) => call("PUT", "/projects/p1/file", { path, text, stamp: (await read(path)).stamp });
    await call("POST", `/jobs/${job.id}/accept`, { files: null });
    await write("README.md", "mine");
    const good = (await read("src/tax.js")).text;
    await write("src/tax.js", `${good}// mine\n`);
    assert.equal((await call("POST", `/jobs/${job.id}/undo`)).body.code, "changed");
    assert.match((await read("src/tax.js")).text, /mine/);
    await write("src/tax.js", good);
    assert.equal((await call("POST", `/jobs/${job.id}/undo`)).status, 204);
    assert.equal((await read("README.md")).text, "mine");
    assert.match((await read("src/tax.js")).text, /Math\.floor/);
    // Nobody has to take a result: the next job may begin right away.
    assert.equal((await call("POST", "/jobs", NEW)).status, 200);
    assert.equal(server.demo.events.findLast(({ body }) => body.kind === "job" && body.job.id === job.id).body.job.state, "stopped");
    await server.close();
  },
  async "a tree of 50,000 files opens, and follows what changes"() {
    const files = Object.fromEntries(Array.from({ length: 50_000 }, (_, n) => [`many/${n % 50}/f${n}.js`, ""]));
    const demo = new DemoServer({ files });
    const tree = new TreeModel(demoLink(demo), "p1");
    demo.listen(0, (event) => tree.hear(event));
    await tree.open("many");
    for (let n = 0; n < 50; n++) await tree.open(`many/${n}`);
    assert.equal(tree.get().rows.length, 50_051);
    demo.handle("POST", "/projects/p1/entries", { path: "many/7/new.js", kind: "file" });
    const until = Date.now() + 5000;
    const found = () => tree.get().rows.find(({ entry }) => entry.path === "many/7/new.js");
    while (!found() && Date.now() < until) await new Promise((go) => setTimeout(go, 50));
    assert.equal(found()?.entry.git, "untracked");
    assert.equal(tree.get().rows.find(({ entry }) => entry.path === "many/7").entry.git, "changed");
  },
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
    const status = await new Promise((done) => request({ port, host: "127.0.0.1", path: "/api/dev/projects", headers: { host: "evil.example", "x-floor-six-token": server.token } }, (answer) => { answer.resume(); done(answer.statusCode); }).end());
    assert.equal(status, 403);
    await server.close();
  },
  "new lines go in the place of the chosen ones, and only of those"() {
    assert.equal(withLines("a\nb\nc\n", { from: 2, to: 2, text: "b" }, "x\ny"), "a\nx\ny\nc\n");
    assert.equal(withLines("a\nb\nc", { from: 2, to: 3, text: "b\nc" }, ""), "a");
    assert.equal(withLines("a", { from: 1, to: 1, text: "a" }, ""), "");
    assert.equal(withLines("a\nB\nc", { from: 2, to: 2, text: "b" }, "x"), null);
  },
  "a job always says where it is and whether it is your turn"() {
    const at = (state, dirty = false, asks = []) => { const { at, yours } = stageOf({ job: { state }, asks, agents: [{ id: "teo", state: "asking" }] }, dirty); return `${at} ${yours}`; };
    assert.equal(stageOf(null, true).at, "give");
    assert.deepEqual(["planning", "approval", "working", "merging", "ready"].map((state) => at(state)), ["approve false", "approve true", "work false", "work false", "take true"]);
    assert.equal(at("working", false, [{ agent: "teo", answer: null }]), "work true");
    assert.deepEqual([at("accepted", true), at("accepted")], ["commit true", "give true"]);
    assert.equal(lineFor(`${"word ".repeat(30)}\nmore`).length <= 72, true);
    assert.equal(lineFor("  Fix it\n\nplease"), "Fix it");
  },
  async "somebody new is led through a whole job, with a key or without"() {
    const at = (state, dirty = false, asks = []) => guideOf(stageOf(state && { job: { state }, asks, agents: [{ id: "teo", state: "asking" }] }, dirty), true);
    const way = [at(null), at("planning"), at("approval"), at("working"), at("working", false, [{ agent: "teo", answer: null }]), at("ready"), at("accepted", true), at("accepted")];
    assert.deepEqual(["connect", ...way], [...GUIDE]);
    assert.equal(guideOf(stageOf(null, false), false), "connect");
    assert.deepEqual([at("failed"), at("stopped"), at("paused")], [null, null, null]);
    assert.equal(clean({ guide: false }).guide, false);
  },
  async "a problem comes with the button that helps"() {
    assert.deepEqual(["badKey", "noGit", "notFound", "offline", "exists", "tooLarge"].map((code) => fixOf({ code })), ["settings", "init", "files", "retry", null, null]);
    assert.deepEqual(["badKey", "offline", "internal"].map((code) => fixOf({ code }, false)), [null, "retry", "reload"]);
    const busy = { code: "offline", message: "The maker is too busy at the moment." };
    // The words go back into the box only when nobody works on them any more.
    assert.deepEqual([fixOfTrouble(busy, false), fixOfTrouble(busy, true)], [null, "again"]);
    assert.equal(fixOfTrouble({ code: "budget", message: "The limit for this job is reached." }, false), "settings");
    assert.equal(fixOfTrouble({ code: "internal", message: "x" }, true), "again");
  },
  async "the demo repairs chosen lines and shows a picture, and says so when it has no answer"() {
    const link = demoLink(new DemoServer({ files: { ...await sampleFiles(), "docs/shop.png": SHOP }, lang: "vi" }));
    const ask = async (path, line) => { const { text } = await link.call("GET", `/projects/p1/file?path=${path}`); return link.call("POST", "/projects/p1/change", { path, text, from: line, to: line, wish: "Sửa" }); };
    assert.equal((await ask("src/tax.js", 5)).text, "  return Math.round(cents * RATE);");
    assert.match((await ask("src/coupons.js", 12)).text, /left \* COUPONS/);
    assert.match((await ask("src/money.js", 3)).text, /padStart\(2, "0"\)/);
    const none = await ask("src/tax.js", 1);
    assert.deepEqual([none.text, /tax\.js/.test(none.said), none.spend.usd], [null, true, 0]);
    assert.equal((await link.call("GET", "/projects/p1/file?path=docs/shop.png")).state, "binary");
    const { kind, data } = await link.call("GET", "/projects/p1/picture?path=docs/shop.png");
    assert.equal(kind, "image/png");
    assert.equal(Buffer.from(data, "base64").subarray(1, 4).toString(), "PNG");
    await assert.rejects(link.call("GET", "/projects/p1/picture?path=src/tax.js"), { code: "notText" });
    assert.equal((await link.call("GET", "/projects/p1/search?q=iVBOR")).hits.length, 0);
  },
  async "files and git in the stand-in keep to the contract"() {
    const server = await devFake();
    const call = talk(server);
    const { body: file } = await call("GET", "/projects/p1/file?path=src/tax.js");
    assert.equal((await call("PUT", "/projects/p1/file", { path: "src/tax.js", text: `${file.text}// x\n`, stamp: file.stamp })).status, 200);
    assert.equal((await call("PUT", "/projects/p1/file", { path: "src/tax.js", text: "", stamp: file.stamp })).body.code, "changed");
    assert.equal((await call("GET", "/projects/p1/file?path=../x")).body.code, "outside");
    assert.equal((await call("GET", "/projects/p1/tree?path=")).body.entries.find(({ name }) => name === "src").git, "changed");
    const parts = async (staged) => (await call("POST", "/projects/p1/git/diff", { path: "src/tax.js", staged })).body.files[0]?.hunks ?? [];
    const [part] = await parts(false);
    assert.equal((await call("POST", "/projects/p1/git/part", { path: "src/tax.js", staged: false, hunk: part })).body.files[0].staged, "changed");
    assert.equal((await parts(false)).length, 0);
    assert.equal((await call("POST", "/projects/p1/git/part", { path: "src/tax.js", staged: false, hunk: part })).body.code, "changed");
    assert.equal((await call("POST", "/projects/p1/git/part", { path: "src/tax.js", staged: true, hunk: (await parts(true))[0] })).body.files[0].staged, null);
    assert.equal((await call("POST", "/projects/p1/git/stage", { paths: ["src/tax.js"] })).body.files[0].staged, "changed");
    assert.equal((await call("POST", "/projects/p1/git/commit", { message: "Try" })).body.files.length, 0);
    assert.equal((await call("GET", "/projects/p1/search?q=RATE&case=1")).body.hits.length, 2);
    for (const link of [httpLink(server.base, server.token), demoLink(server.demo)]) {
      const parts = [];
      await link.lines("/projects/p1/search/live?q=RATE&case=1", (part) => parts.push(part), new AbortController().signal);
      assert.equal(parts.flatMap(({ hits }) => hits).length, 2);
      assert.equal(parts.at(-1).done, true);
    }
    await server.close();
  },
  async "files and folders get their sign by name"() {
    const icons = JSON.parse(await readFile(new URL("../src/dev/icons.json", import.meta.url), "utf8"));
    const of = (name, kind = "file", open = false) => iconOf(icons, name, kind, open);
    assert.deepEqual(["a.ts", "App.TSX", "page.html", "vite.config.ts", "package.json", "README.md", "AGENTS.md", "main.rs", "what.is.this", "constructor"].map((name) => of(name)), ["typescript", "typescript_react", "html", "vite", "package_json", "readme", "robots", "rust", "file", "file"]);
    assert.deepEqual([of("src", "folder"), of("src", "folder", true), of(".claude", "folder"), of("zzz", "folder", true), of("constructor", "folder")], ["folder_src", "folder_src__open", "folder_robot", "folder__open", "folder"]);
    for (const kind of ["files", "ends", "folders"]) for (const [name, icon] of Object.entries(icons[kind])) assert.ok(icons.icons[icon], `${name}: ${icon}`);
    assert.match(icons.licence, /MIT License/);
  },
  "the box for a project knows a folder from an address"() {
    const at = (text) => { const found = projectAt(text); return found && `${found.address} ${found.name}`; };
    const six = "https://github.com/mrchaosdev/floor-six floor-six";
    for (const text of ["https://github.com/mrchaosdev/floor-six", " github.com/mrchaosdev/floor-six/ ", "https://github.com/mrchaosdev/floor-six/tree/next/src?a=1#b", "git clone https://github.com/mrchaosdev/floor-six"]) assert.equal(at(text), six, text);
    assert.equal(at("git@github.com:a/b.git"), "https://github.com/a/b.git b");
    assert.equal(at("https://gitlab.com/a/group/b/-/tree/main"), "https://gitlab.com/a/group/b b");
    for (const text of ["", "C:\\work\\shop", "/home/an/shop", "https://github.com/a", "http://x.test/a/b", "https://", "floor-six"]) assert.equal(at(text), null, text);
    // A key in it goes no further than the name in front of it, which the server refuses.
    assert.equal(at("https://me:key@github.com/a/b"), "https://me@github.com/a/b b");
    assert.deepEqual(["C:\\work", "c:/", "/home", "\\\\pc\\a", "//pc/a", "work", "C:"].map(isWhole), [true, true, true, false, false, false, false]);
  },
  async "the guess of a price comes from jobs of the same team, or not at all"() {
    const mates = [{ model: "a" }, { model: "b" }];
    const job = (usd, state = "accepted", model = "a") => ({ job: { state, spend: { usd } }, agents: [{ model }] });
    assert.equal(guessOf([job(1), job(2)], mates), null);
    // Stopped, another model, no known price, and nobody at work: none of them says anything about the next one.
    assert.equal(guessOf([job(1), job(2), job(9, "stopped"), job(9, "accepted", "c"), job(null), { ...job(9), agents: [] }], mates), null);
    assert.deepEqual(guessOf([job(3), job(1), job(2, "ready", "b")], mates), { jobs: 3, low: 1, usual: 2, high: 3 });
    assert.deepEqual(guessOf([job(4), job(1), job(2), job(3)], mates), { jobs: 4, low: 1, usual: 2.5, high: 4 });
    assert.equal(guessOf([job(99), ...Array.from({ length: 10 }, () => job(1))], mates).high, 1);
  },
  "the day of the team is counted from midnight on, and the moon is the real one"() {
    const book = (created) => ({
      job: { created }, plan: { parts: [{ id: "tax", agent: "teo" }] }, files: { teo: { files: [{ added: 4, removed: 1 }] } },
      reviews: [{ part: "tax", passed: false }, { part: "tax", passed: true }], runs: [{ agent: "ti", test: true, state: "failed" }, { agent: "ti", test: true, state: "passed" }],
    });
    const teo = { id: "teo", passed: 1, added: 4, removed: 1, whipped: 1 }, ti = { id: "ti", passed: 0, added: 0, removed: 0, whipped: 1 };
    assert.deepEqual(dayOf([book(5), book(20)], 10), [teo, ti]);
    assert.deepEqual(dayOf([book(5)], 10), []);
    // Full on the 24th of December 2026, new on the 9th.
    assert.ok(Math.abs(moonOf(Date.UTC(2026, 11, 24, 1, 28)) - 0.5) < 0.03);
    const near = moonOf(Date.UTC(2026, 11, 9, 0, 52));
    assert.ok(Math.min(near, 1 - near) < 0.03);
    assert.deepEqual([isLit(0, 0, 0.5), isLit(0, 0, 0), isLit(0.8, 0, 0.2), isLit(-0.8, 0, 0.2), isLit(-0.8, 0, 0.8)], [true, false, true, false, true]);
  },
  "the picture of a job counts what happened"() {
    const job = (state) => ({ kind: "job", job: { state } });
    const book = {
      job: { state: "accepted", spend: { usd: 0.5 } }, agents: [{}, {}],
      log: [{ at: 0, body: job("planning") }, { at: 170_000, body: job("ready") }, { at: 9_000_000, body: job("accepted") }],
      files: { ti: { files: [{ path: "a", added: 1, removed: 2 }] }, teo: { files: [{ path: "a", added: 3, removed: 0 }, { path: "b", added: 1, removed: 1 }] } },
      reviews: [{ passed: false }, { passed: true }],
      runs: [{ test: true, state: "failed", agent: "ti" }, { test: false, state: "failed", agent: "ti" }, { test: true, state: "failed", agent: null }],
    };
    assert.deepEqual(bragOf(book), { hands: 2, minutes: 3, files: 2, added: 5, removed: 3, back: 1, red: 1, usd: 0.5 });
  },
  "the film of a job cuts the long waits and shows what came back with who wrote it"() {
    const agent = (id, state, doing = "") => ({ kind: "agent", agent: { id, name: id, state, doing } });
    const log = [
      [0, null, { kind: "job", job: { state: "planning" } }], [1000, null, { kind: "plan", plan: { parts: [{ id: "tax", title: "Tax", agent: "teo" }] } }],
      [1000, "hai", { kind: "step", step: {} }],
      // Somebody slept before they approved.
      [9_000_000, "teo", agent("teo", "working", "tax.js")], [9_001_000, "teo", agent("teo", "working", "test.js")],
      [9_001_500, "teo", { kind: "run", run: { test: true, state: "failed", command: "npm test" } }], [9_002_000, "bom", { kind: "review", review: { part: "tax", passed: false, notes: [] } }],
      [9_001_000, "teo", agent("teo", "done")],
    ].map(([at, who, body], seq) => ({ seq, at, agent: who, body }));
    const film = filmOf({ log, agents: [{ id: "hai" }] });
    const [hai, teo] = film.lanes;
    assert.deepEqual(hai.spans.map(({ from, state }) => [from, state]), [[1000, "thinking"]]);
    assert.deepEqual(film.times, [0, 1000, 1000, 3500, 4500, 5000, 5500, 5500]);
    assert.equal(film.length, 5500);
    assert.deepEqual(teo.spans, [{ from: 3500, to: 5500, state: "working" }, { from: 5500, to: 5500, state: "done" }]);
    assert.deepEqual(film.marks.map(({ agent, kind, at }) => [agent, kind, at]), [["teo", "red", 5000], ["teo", "back", 5500]]);
    assert.deepEqual([0, 999, 1000, 5000, 9999].map((time) => linesAt(film, time)), [1, 1, 3, 6, 8]);
    assert.equal(until(teo.doings, 4400, ({ at }) => at).text, "tax.js");
    assert.equal(until(teo.doings, 3000, ({ at }) => at), undefined);
  },
  "a clip shows the whip, the signs and the corn at the moment they came"() {
    const lane = (id, from, to) => ({ agent: { id }, doings: [], spans: [{ from: 0, to: from, state: "waiting" }, { from, to, state: "working" }, { from: to, to, state: "done" }] });
    const film = { length: PLAYS, times: [], lanes: [lane("hai", 0, 0), lane("teo", 1000, 3000)], marks: [{ at: 2000, n: 1, agent: "teo", kind: "red" }, { at: 4000, n: 2, agent: "teo", kind: "back" }, { at: 5000, n: 3, agent: "teo", kind: "good" }, { at: 6000, n: 4, agent: "teo", kind: "merged" }] };
    const at = (ms) => { const { actors: [hai, teo], ...rest } = momentOf(film, ms); return { hai, teo, ...rest }; };
    assert.deepEqual([at(0).teo.state, at(0).teo.grown, at(0).struck, at(0).back, at(0).red], ["waiting", 0, null, 0, 0]);
    assert.deepEqual([at(2310).struck, at(2310).teo.sign, at(2310).red, at(2310).back], [{ id: "teo", swing: 0.5 }, "bad", 1, 0]);
    assert.deepEqual([at(3500).struck, at(3500).teo.sign], [null, null]);
    assert.deepEqual([at(4100).back, at(5100).teo.sign, at(5100).teo.grown, at(6100).teo.grown], [1, "good", 0.8, 1]);
    // Who leads has no part, and grows with the others.
    assert.equal(at(5100).hai.grown, 0.8);
    assert.equal(at(CLIP).part, 1);
    for (let ms = 0, old = 0; ms <= CLIP; ms += 100) { const { grown } = at(ms).teo; assert.ok(grown >= old, `the corn shrinks at ${ms}`); old = grown; }
    // Nothing happened in it, and nothing breaks.
    assert.deepEqual(momentOf({ length: 1, times: [], lanes: [], marks: [] }, 100).actors, []);
  },
  "the report of the twenty jobs does not say more than it knows"() {
    const [low, high] = between(20, 20);
    assert.ok(low > 0.83 && low < 0.85 && high > 0.999);
    assert.deepEqual(between(0, 0), [0, 1]);
    const row = { task: "stock", size: "one", model: "m", coders: 1, passed: true, usd: 0.1, seconds: 10, back: 0 };
    const text = report([row, { ...row, passed: false, usd: null, seconds: 30 }, { ...row, coders: 3 }, { ...row, passed: false, broken: true }]);
    assert.match(text, /\| m, 1 writing \| 1 of 2 \|/);
    assert.match(text, /\| stock \| 1 of 2 \| 1 of 1 \|/);
    assert.match(text, /1 more broke off/);
    assert.ok(!text.includes("can be split"));
  },
  "clothes stay with who wears them, and only clothes that there are"() {
    const all = dressed({}, "teo", { hat: "leaf" });
    assert.deepEqual(all, { teo: { shirt: "usual", hat: "leaf" } });
    assert.deepEqual(dressed(all, "teo", { shirt: "star" }), { teo: { shirt: "star", hat: "leaf" } });
    assert.deepEqual(dressed(all, "teo", { hat: "none" }), {});
    assert.deepEqual(cleanClothes({ teo: { shirt: "gold", hat: "wool" }, ti: 5, tun: null, bom: { hat: "pan" } }), { teo: { shirt: "usual", hat: "wool" } });
    for (const other of [null, "x", [{ hat: "leaf" }], 5]) assert.deepEqual(cleanClothes(other), {});
    const many = cleanClothes(Object.fromEntries(Array.from({ length: 60 }, (_, n) => [`moi-${n}`, { hat: "crown" }])));
    assert.equal(Object.keys(many).length, 40);
    assert.ok("moi-59" in many && !("moi-0" in many));
    assert.deepEqual(clean({ clothes: all }).clothes, all);
    assert.deepEqual(outfitOf({ fun: true, clothes: all }, "teo").hat, "leaf");
    assert.deepEqual(outfitOf({ fun: false, clothes: all }, "teo"), PLAIN);
    for (const hat of HATS.slice(1)) {
      assert.ok(HAT_ART[hat].rows.every((row) => row.length === 16), hat);
      assert.equal(hatBits(hat).length, HAT_ART[hat].rows.join("").replaceAll(".", "").length, `${hat} has a colour that does not exist`);
    }
    for (const shirt of SHIRTS.slice(1)) assert.match(dye(shirt, 7, 11, false, true), /^#[0-9a-f]{6}$/);
  },
  "the source that is published belongs to the BusyBox in the program"() {
    assert.match(whichSource().commit, /^[0-9a-f]{40}$/);
  },
  async "errors while typing belong to the last text, and only to files that are open"() {
    assert.deepEqual([wordAt("const tổng = $a(b);", 8), wordAt("const tổng = $a(b);", 16), wordAt("a  b", 3), wordAt("", 1)], ["tổng", "$a", "", ""]);
    const asked = [], waiting = [], sleep = (ms) => new Promise((done) => setTimeout(done, ms));
    let help = { on: false, languages: [{ name: "TypeScript", files: ["ts"], program: "tsc", install: "" }, { name: "Python", files: ["py"], program: null, install: "" }] };
    const desk = new CodeDesk({ demo: false, call: async (method, path, body) => {
      asked.push(`${method} ${path}`);
      if (method === "GET") return help;
      if (method === "PUT") return undefined;
      return new Promise((done, fail) => waiting.push({ text: body.text, done, fail }));
    } }, "p1");
    const wrong = (text) => ({ ready: true, problems: [{ line: 1, column: 1, text, error: true }] });
    await desk.load(); await desk.load();
    assert.deepEqual(asked, ["GET /projects/p1/code"]);
    desk.check("a.ts", () => "x", 0);
    await sleep(5);
    assert.equal(waiting.length, 0, "it asked without a yes");
    await desk.allow(true);
    assert.deepEqual([desk.speaks("src/A.TS"), desk.speaks("a.py"), desk.speaks("ts")], [true, false, false]);
    desk.check("a.ts", () => "old", 0); await sleep(5);
    desk.check("a.ts", () => "new", 0); await sleep(5);
    waiting[1].done(wrong("new")); await sleep(1);
    waiting[0].done(wrong("old")); await sleep(1);
    assert.deepEqual(desk.get().found["a.ts"].map(({ text }) => text), ["new"]);
    desk.check("a.ts", () => "late", 0); await sleep(5);
    desk.forget("a.ts");
    waiting[2].done(wrong("late")); await sleep(1);
    assert.deepEqual(desk.get().found, {});
    desk.check("a.ts", () => "gone", 0); await sleep(5);
    waiting[3].fail({ code: "notFound", message: "It ended.", detail: null }); await sleep(1);
    assert.deepEqual([desk.get().broken, desk.speaks("a.ts")], ["It ended.", false]);
    await desk.allow(true);
    assert.ok(desk.speaks("a.ts"));
    const demo = new CodeDesk({ demo: true, call: () => assert.fail("the demo has nobody to ask") }, "p1");
    await demo.load();
    assert.equal(demo.speaks("a.ts"), false);
  },
  async "the installers take away what they brought, and nothing else"() {
    const root = new URL("../", import.meta.url), read = (path) => readFile(new URL(path, root), "utf8");
    const pack = await read("build/3am.mjs"), unix = await read("packaging/unix/install.sh");
    const packed = [...pack.matchAll(/join\(folder, "([^"]+)"\)/g)].map(([, name]) => name), named = /^files="([^"]+)"$/m.exec(unix)[1].split(" ");
    assert.ok(packed.length > 6);
    for (const name of packed) {
      const only = /BUSYBOX|GPL/.test(name) ? "windows" : /install\.sh|3am\.svg/.test(name) ? "unix" : "";
      if (only !== "unix") assert.ok(taken().includes(name), `the uninstaller of Windows leaves ${name}`);
      if (only !== "windows") assert.ok(named.includes(name), `install.sh forgets ${name}`);
    }
    // Never a whole folder: somebody may have put something of their own into it.
    assert.doesNotMatch(await read("packaging/windows/3am.nsi"), /RMDir\s+\/r/i);
    assert.doesNotMatch(unix, /rm -\w*r/);
    const picture = icon(await read("public/favicon.svg"));
    assert.deepEqual([picture.readUInt16LE(2), picture.readUInt16LE(4), picture[6]], [1, 4, 16]);
    assert.equal(picture.readUInt32LE(6 + 16 * 3 + 8) + picture.readUInt32LE(6 + 16 * 3 + 12), picture.length);
    if (process.platform === "win32") return;
    const all = await mkdtemp(join(tmpdir(), "3am-install-")), home = join(all, "ho me$x%"), from = join(all, "new"), put = join(home, ".local/share/3am"), link = join(home, ".local/bin/3am");
    const run = (file, ...words) => spawnSync("sh", [file, ...words], { env: { PATH: process.env.PATH, HOME: home }, encoding: "utf8" }).status;
    const there = (path) => access(path).then(() => true, () => false);
    try {
      await mkdir(home); await mkdir(from);
      await writeFile(join(from, "install.sh"), unix.replaceAll("\r", ""));
      await writeFile(join(from, "3am"), '#!/bin/sh\necho "$*" >> "$HOME/ran"\n[ ! -e "$HOME/broken" ]\n');
      await chmod(join(from, "3am"), 0o755);
      const setup = join(from, "install.sh"), own = join(put, "install.sh");
      assert.deepEqual([run(setup), run(setup), run(own), spawnSync(link, ["hello"], { env: { PATH: process.env.PATH, HOME: home } }).status], [0, 0, 1, 0]);
      await writeFile(join(home, "broken"), "");
      assert.equal(run(own, "--remove", "--all"), 1);
      assert.ok(await there(own), "what could not be taken away needs the program for another try");
      await rm(join(home, "broken"));
      await writeFile(join(put, "mine.txt"), "not of 3AM");
      assert.equal(run(own, "--remove"), 0);
      assert.deepEqual([await there(link), await there(own), await there(join(put, "mine.txt"))], [false, false, true]);
      assert.equal(await readFile(join(home, "ran"), "utf8"), "hello\n--leave --yes\n");
      await symlink("/bin/sh", link);
      assert.equal(run(setup), 1, "a program of somebody else with this name stays");
    } finally { await rm(all, { recursive: true, force: true }); }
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
