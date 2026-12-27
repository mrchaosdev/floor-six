import assert from "node:assert/strict";
import { createServer as createHttp } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { counts, fakeApi, message } from "./fake.mjs";

const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
const load = (path) => vite.ssrLoadModule(path);
const [{ claudeUses: usesOf, geminiUse, gptUse }, { schedule }, { coach, toJob }, { lesson, toPrompt }, { Director, FINAL }, { keepTime }, { MODELS, money, priceOf, sum }, { handle }, { connection, liveCrew }] = await Promise.all(["/src/engines.ts", "/src/schedule.ts", "/src/own.ts", "/src/lesson.ts", "/src/director.ts", "/src/clock.ts", "/src/cost.ts", "/src/server.ts", "/src/live.ts"].map(load));
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

/** Turns the office clock until something is true. */
async function until(director, done) {
  for (let i = 0; i < 20000 && !done(); i++) { director.tick(0.1); await new Promise((go) => setImmediate(go)); }
  assert.ok(done(), `stuck while ${director.view.phase}`);
}
const use = (model, input, output, more) => ({ model, input, output, write: 0, writeLong: 0, read: 0, ...more });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

async function pretend(options) {
  const { api, asked } = fakeApi(options);
  const site = createHttp((request, response) => void handle(request, response));
  for (const server of [api, site]) await new Promise((go) => server.listen(0, "127.0.0.1", go));
  const address = `http://127.0.0.1:${api.address().port}`;
  const fake = { ANTHROPIC_BASE_URL: address, OPENAI_BASE_URL: `${address}/v1`, GOOGLE_GEMINI_BASE_URL: address };
  const old = Object.fromEntries(Object.keys(fake).map((name) => [name, process.env[name]]));
  const { fetch } = globalThis;
  Object.assign(process.env, fake);
  connection.keys = { claude: "test", gpt: "test", gemini: "test" };
  globalThis.fetch = (url, init) => fetch(typeof url === "string" && url.startsWith("/") ? `http://127.0.0.1:${site.address().port}${url}` : url, init);
  return { asked, stop() {
    globalThis.fetch = fetch;
    connection.keys = {};
    for (const [name, value] of Object.entries(old)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
    for (const server of [api, site]) { server.closeAllConnections(); server.close(); }
  } };
}
/** Real answers take real time, so this one waits instead of counting turns. */
async function untilReal(director, done) {
  const begin = Date.now();
  while (!done() && Date.now() - begin < 30_000) { director.tick(0.1); await wait(1); }
  assert.ok(done(), `stuck while ${director.view.phase}: ${director.view.chat.at(-1).text}`);
}
const office = () => Object.assign(new Director(), { still: true });

const tests = {
  "a chain gains nothing, separate parts do"() {
    assert.equal(schedule([[]], 1).total, 8);
    assert.equal(schedule([[], [0], [1], [2]], 3).total, 23);
    assert.equal(schedule([[], [], [], [], [], []], 6).total, 13);
  },
  "nobody does two things at once"() {
    for (let workers = 1; workers <= 6; workers++) {
      const { slots } = schedule([[], [0], [], [2], [0, 1]], workers);
      for (let lane = 0; lane <= workers + 1; lane++) slots.filter((slot) => slot.lane === lane).sort((a, b) => a.from - b.from).forEach((slot, i, all) => assert.ok(!i || slot.from >= all[i - 1].to));
    }
  },
  "the coach finds the mistakes in the example"() {
    for (const lang of ["en", "vi"]) assert.deepEqual(coach(lesson(lang).own.sample, lang === "vi").map(({ id }) => id), ["vague2", "goal3", "chain"]);
  },
  async "a part without a goal ends up on your list"() {
    const director = office();
    void director.lead(toJob(lesson("en").own.sample, "en"));
    await until(director, () => director.view.phase === "asking");
    assert.match(toPrompt(director.view.plan, true), /Needs first: guest-list\.csv/);
    director.approve();
    await until(director, () => director.view.phase === "done");
    assert.match(director.papers[FINAL].output.review[0], /No goal/);
  },
  async "without the checker the mistake gets through"() {
    for (const away of [false, true]) {
      const director = office();
      if (away) director.setHired("review", false);
      director.askFirst = false;
      void director.listen("Open my bakery on Saturday");
      await until(director, () => director.view.phase === "done");
      assert.equal(director.papers.poster.output.lines[0].startsWith("Sunday"), away);
    }
  },
  "prices follow the list"() {
    near(priceOf(use(MODELS.claude.opus, 50_000, 15_000)), 0.5);
    near(priceOf(use(MODELS.claude.opus, 10_000, 15_000, { read: 40_000 })), 0.348);
    near(priceOf(use(MODELS.claude.sonnet, 0, 0, { write: 1e6, writeLong: 1e6 })), 6.5);
    near(priceOf(use(MODELS.claude.haiku, 100_000, 1000)), 0.0105);
    near(priceOf(use(MODELS.claude.haiku, 60_000, 1000, { read: 40_001 })), 0.0345 + 0.00000005);
    near(priceOf(use(MODELS.claude.opus, 1e6, 0, { us: true })), 4.4);
    near(priceOf(use("claude-haiku-4-5-20251001", 1e6, 0)), 1);
    assert.equal(priceOf(use("my-own-model", 1000, 1000)), null);
    assert.deepEqual([money(0, "en"), money(0.00001, "en"), money(0.0123, "vi"), money(1.5, "en")], ["$0.00", "<$0.0001", "$0,0123", "$1.50"]);
  },
  "a model that declined is charged only when the rules say so"() {
    const pair = (category, output) => usesOf(message({
      model: "claude-opus-4-8", content: [{ type: "fallback", trigger: { type: "refusal", category } }, { type: "text", text: "{}" }],
      usage: { ...counts(412, 264), iterations: [{ type: "message", model: "claude-opus-5-6", ...counts(500, output) }, { type: "fallback_message", model: "claude-opus-4-8", ...counts(412, 264) }] },
    }), "claude-opus-5-6");
    const second = (412 * 5 + 264 * 25) / 1e6;
    near(sum([{ uses: pair("cyber", 0) }]).cost, second);
    near(sum([{ uses: pair("bio", 0) }]).cost, second + 0.002);
    near(sum([{ uses: pair("cyber", 10) }]).cost, second + 0.0022);
    const refused = (category) => usesOf(message({ stop_reason: "refusal", stop_details: { type: "refusal", category }, usage: { ...counts(1000, 0) } }));
    near(priceOf(refused(null)[0]), 0);
    near(priceOf(refused("bio")[0]), 0.004);
  },
  async "real agents: every call lands on the right bill, whoever makes the model"() {
    const claude = "claude", gpt = "gpt", gemini = "gemini";
    for (const team of [{ lead: claude, gather: claude, analyse: claude, make1: claude, make2: claude, review: claude }, { lead: claude, gather: gemini, analyse: claude, make1: gemini, make2: claude, review: gpt }, { lead: gpt, gather: gpt, analyse: gpt, make1: claude, make2: gpt, review: gemini }]) {
      const api = await pretend();
      try {
        const director = office();
        director.setCrew(liveCrew);
        director.connect([claude, gpt, gemini]);
        director.setMakers(team);
        director.askFirst = false;
        void director.listen("Write a letter about the move");
        await untilReal(director, () => director.view.phase === "done");
        const { spends, job } = director.view;
        assert.equal(spends.length, api.asked.length);
        assert.ok(spends.every((spend) => spend.real && spend.job === job && !spend.uses.some((it) => it.partial)));
        const of = (who, step) => spends.filter((spend) => spend.who === who && spend.step === step).length;
        assert.deepEqual([of("lead", "plan"), of("gather", "make"), of("gather", "fix"), of("make1", "make"), of("review", "check"), of("lead", "merge")], [1, 1, 1, 1, 4, 1]);
        for (const { who, uses } of spends) assert.equal(uses[0].model, MODELS[team[who]][director.view.models[who]]);
        const calls = [["lead", 2], ["gather", 2], ["make1", 1], ["review", 4]];
        near(sum(spends).cost, calls.reduce((all, [who, times]) => all + times * priceOf(use(MODELS[team[who]][director.view.models[who]], team[who] === claude ? 1000 : 800, 100, { read: team[who] === claude ? 0 : 200 })), 0));
        for (const { maker, sent } of api.asked) if (maker !== claude) assert.equal(sent.store, false);
      } finally { api.stop(); }
    }
  },
  async "a call that breaks off still counts, and says it is not all"() {
    for (const maker of ["claude", "gpt", "gemini"]) {
      const api = await pretend({ broken: "make" });
      try {
        const director = office();
        director.setCrew(liveCrew);
        director.connect([maker]);
        director.askFirst = false;
        void director.listen("Write a letter about the move");
        await untilReal(director, () => director.view.phase === "idle" && director.view.plan);
        const made = director.view.spends.filter((spend) => spend.step === "make");
        assert.equal(made.length, 1);
        assert.ok(made[0].uses[0].partial);
        assert.equal(made[0].uses[0].input, maker === "claude" ? 1000 : 0);
        const before = director.view.spends.length;
        director.setCrew(director.script);
        assert.equal(director.view.spends.length, before);
      } finally { api.stop(); }
    }
  },
  "other makers count in their own way"() {
    const gpt = gptUse("gpt-6.2-sol", { input_tokens: 12_000, output_tokens: 500, input_tokens_details: { cached_tokens: 4000, cache_write_tokens: 7000 } });
    near(priceOf(gpt), (1000 * 2 + 4000 * 0.1 + 7000 * 2.5 + 500 * 10) / 1e6);
    near(priceOf(use("gpt-6.2-sol", 300_000, 1000)), (300_000 * 4 + 1000 * 15) / 1e6);
    near(priceOf(use("gpt-6.3-astra-2026-12-01", 1e5, 0)), 0.8);
    near(priceOf(geminiUse("gemini-helium", { total_input_tokens: 62, total_output_tokens: 171, total_thought_tokens: 297 })), (62 * 1.5 + 468 * 7.5) / 1e6);
  },
  "a maker without a key is never put to work"() {
    const director = office();
    director.setModel("review", "sonnet", "gpt");
    assert.equal(director.view.makers.review, "gpt");
    director.connect(["gemini"]);
    assert.equal(director.view.makers.review, "gpt");
    director.setCrew(liveCrew);
    assert.deepEqual([...new Set(Object.values(director.view.makers))], ["gemini"]);
    director.connect(["claude", "gpt"]);
    assert.deepEqual([director.view.makers.review, director.view.makers.lead], ["gpt", "claude"]);
    void director.listen("use all gemini");
    assert.match(director.view.chat.at(-1).text, /no key for Gemini/);
    void director.listen("dùng toàn gpt");
    assert.deepEqual([...new Set(Object.values(director.view.makers))], ["gpt"]);
  },
  async "the demo estimates, and nobody pays for a checker who is away"() {
    for (const away of [false, true]) {
      const director = office();
      if (away) director.setHired("review", false);
      director.askFirst = false;
      void director.listen("Open my bakery on Saturday");
      await until(director, () => director.view.phase === "done");
      const { spends } = director.view;
      assert.ok(spends.every((spend) => !spend.real) && sum(spends).cost > 0);
      assert.equal(spends.some((spend) => spend.who === "review"), !away);
      assert.equal(spends.some((spend) => spend.step === "fix"), !away);
      const first = director.view.job;
      void director.listen("Open my bakery on Saturday");
      await until(director, () => director.view.job > first && director.view.phase === "done");
      assert.equal(director.view.spends.filter((spend) => spend.job === first && spend.step !== "talk").length, spends.length);
    }
  },
  async "pausing holds everyone"() {
    const director = office();
    director.pause(true);
    director.tick(0.1);
    assert.equal(director.now, 0);
  },
  async "a hidden tab holds the demo but not real agents"() {
    globalThis.document = { hidden: true };
    for (const live of [true, false]) {
      const director = office();
      director.setCrew({ ...director.script, live });
      const stop = keepTime(director);
      await wait(2500);
      stop();
      assert.equal(director.now > 1, live);
    }
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { await test(); console.log(`ok   ${name}`); } catch (error) { failed++; console.error(`FAIL ${name}\n`, error); }
}
await vite.close();
process.exit(failed ? 1 : 0);
