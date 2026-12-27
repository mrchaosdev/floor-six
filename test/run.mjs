import assert from "node:assert/strict";
import { createServer as createHttp } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { counts, fakeApi, message } from "./fake.mjs";

const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
const load = (path) => vite.ssrLoadModule(path);
const [{ claudeUses: usesOf, explain, compatibleUse, geminiUse, gptUse }, { schedule }, { coach, toJob }, { lesson, toPrompt }, { Director, FINAL }, { keepTime }, { MODELS, money, priceOf, sum }, { handle }, { connection, liveCrew }, { fromHash, planOf, toHash, toLink, waves }] = await Promise.all(["/src/server/engines.ts", "/src/team/schedule.ts", "/src/team/own.ts", "/src/content/lesson.ts", "/src/team/director.ts", "/src/team/clock.ts", "/src/team/cost.ts", "/src/server/server.ts", "/src/team/live.ts", "/src/team/share.ts"].map(load));
const [{ fits, jsonOf }, { makerIn }, { total }] = await Promise.all(["/src/server/check.ts", "/src/content/words.ts", "/src/team/cost.ts"].map(load));
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

/** Turns the office clock until something is true. */
async function until(director, done) {
  for (let i = 0; i < 20000 && !done(); i++) { director.tick(0.1); await new Promise((go) => setImmediate(go)); }
  assert.ok(done(), `stuck while ${director.view.phase}`);
}
const use = (model, input, output, more) => ({ model, input, output, write: 0, writeLong: 0, read: 0, ...more });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

let sites = 0;
async function pretend(options) {
  const { api, asked, seen } = fakeApi(options);
  // Each pretend site looks like another caller, so the tests together do not hit the server's limit.
  const caller = `127.0.${++sites}.1`;
  const site = createHttp((request, response) => { Object.defineProperty(request.socket, "remoteAddress", { value: caller, configurable: true }); void handle(request, response); });
  for (const server of [api, site]) await new Promise((go) => server.listen(0, "127.0.0.1", go));
  const address = `http://127.0.0.1:${api.address().port}`;
  const fake = { ANTHROPIC_BASE_URL: address, OPENAI_BASE_URL: `${address}/v1`, GOOGLE_GEMINI_BASE_URL: address, DEEPSEEK_BASE_URL: `${address}/deepseek`, ZAI_BASE_URL: `${address}/glm` };
  const old = Object.fromEntries(Object.keys(fake).map((name) => [name, process.env[name]]));
  const { fetch } = globalThis;
  Object.assign(process.env, fake);
  connection.keys = { claude: "test", gpt: "test", gemini: "test", deepseek: "ds-test", glm: "zai-test", other: "own-test" };
  connection.other = { url: `${address}/other/v1`, model: "llama3.2" };
  globalThis.fetch = (url, init) => fetch(typeof url === "string" && url.startsWith("/") ? `http://127.0.0.1:${site.address().port}${url}` : url, init);
  const here = `http://127.0.0.1:${site.address().port}/api/floor-six`;
  return { asked, seen, address, here, stop() {
    globalThis.fetch = fetch;
    connection.keys = {};
    connection.other = undefined;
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
/** A job with real agents, up to the point where the test takes over. Waiting goes fast here. */
async function live(options, makers, test, times = {}) {
  const api = await pretend(options);
  const director = Object.assign(office(), { patience: [0.05, 0.05], ...times });
  try {
    director.setCrew(liveCrew);
    director.connect(makers);
    director.setMakers(Object.fromEntries(Object.keys(director.view.makers).map((id) => [id, makers[0]])));
    director.askFirst = false;
    void director.listen("Write a letter about the move");
    await test(director, api);
  } finally {
    director.setCrew(director.script);
    api.stop();
  }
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
  "a plan survives the trip through a link"() {
    for (const lang of ["en", "vi"]) {
      const { sample } = lesson(lang).own;
      assert.deepEqual(fromHash(toHash(sample)), sample);
      assert.deepEqual(planOf(toJob(sample, lang)), sample);
    }
    const full = { ask: "ế🎂".repeat(100), parts: Array.from({ length: 5 }, (_, i) => ({ id: `own-${i + 1}`, title: `${i}`.padEnd(60, "ộ"), goal: "ữ".repeat(140), kind: "make", type: "page", needs: i > 1 ? ["own-1", `own-${i}`] : [] })) };
    assert.deepEqual(fromHash(toHash(full)), full);
    assert.match(toHash(full), /^#plan=[\w-]+z$/);
    assert.deepEqual(waves(full), [[0, 1], [2], [3], [4]]);
    // Ids from the builder are long and random. The link does not carry them.
    const odd = { ask: "x", parts: [{ ...full.parts[0], id: "own-m1-0" }, { ...full.parts[1], id: "own-m1-7", needs: ["own-m1-0"] }] };
    assert.deepEqual(fromHash(toHash(odd)).parts.map(({ id, needs }) => [id, needs]), [["own-1", []], ["own-2", ["own-1"]]]);
  },
  async "a plan from a link starts after one yes, unless it costs money"() {
    const director = office();
    void director.lead(toJob(lesson("en").own.sample, "en"), true);
    await until(director, () => ["asking", "working"].includes(director.view.phase));
    assert.equal(director.view.phase, "working");
    const paid = office();
    paid.setCrew({ ...liveCrew });
    void paid.lead(toJob(lesson("en").own.sample, "en"), true);
    await until(paid, () => ["asking", "working"].includes(paid.view.phase));
    assert.equal(paid.view.phase, "asking");
    paid.setCrew(paid.script);
  },
  "a link from your own computer opens the public page"() {
    const { sample } = lesson("en").own;
    assert.ok(toLink(sample, { hostname: "localhost", origin: "http://localhost:5173", pathname: "/" }).startsWith("https://mrchaosdev.github.io/floor-six/#plan="));
    assert.ok(toLink(sample, { hostname: "a.example", origin: "https://a.example", pathname: "/six/" }).startsWith("https://a.example/six/#plan="));
  },
  "a damaged or made up link is refused"() {
    const hash = toHash(lesson("vi").own.sample);
    assert.equal(fromHash("#plan"), null);
    assert.equal(fromHash("#floor"), null);
    for (let n = 6; n < hash.length; n++) assert.equal(fromHash(hash.slice(0, n)), "broken");
    const forge = (value) => fromHash(`#plan=${Buffer.from(JSON.stringify(value)).toString("base64url")}z`);
    const part = ["a", "b", 0, 0, []];
    assert.equal(forge([1, "x", [part]]).parts.length, 1);
    for (const bad of [null, {}, [2, "x", [part]], [1, "x", []], [1, "x", Array(6).fill(part)], [1, 5, [part]], [1, " ", [part]], [1, "x", [["", "b", 0, 0, []]]], [1, "x", [["a", "b", 9, 0, []]]], [1, "x", [["a", "b", "map", 0, []]]], [1, "x", [["a", "b", 0, "at", []]]], [1, "x", [["a", "b", 0, 0, [0]]]], [1, "x", [["a", "b", 0, 0, [-1]]]], [1, "x", [["a", "b", 0, 0]]]]) assert.equal(forge(bad), "broken", JSON.stringify(bad));
    assert.equal(forge([1, "y".repeat(999), [part]]).ask.length, 300);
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
  async "a call that breaks off still counts, and is made again by itself"() {
    for (const maker of ["claude", "gpt", "gemini"]) {
      await live({ trouble: ({ step, nth }) => (step === "make" && nth === 0 ? "cut" : undefined) }, [maker], async (director, api) => {
        await untilReal(director, () => director.view.phase === "done");
        const { spends } = director.view;
        assert.equal(spends.length, api.asked.length);
        const [cut, ...others] = spends.filter((spend) => spend.step === "make");
        assert.equal(others.length, 2);
        assert.ok(cut.uses[0].partial && !others.some(({ uses }) => uses[0].partial));
        assert.equal(cut.uses[0].input, maker === "claude" ? 1000 : 0);
        director.setCrew(director.script);
        assert.equal(director.view.spends.length, spends.length);
      });
    }
  },
  async "a maker that is busy is asked three times, then another one steps in"() {
    for (const [out, other] of [["claude", "gpt"], ["gpt", "gemini"], ["gemini", "claude"]]) {
      await live({ trouble: ({ maker, step }) => (maker === out && step === "make" ? 529 : undefined) }, [out, other], async (director, api) => {
        await untilReal(director, () => director.view.phase === "done");
        const first = api.asked.filter((call) => call.step === "make");
        assert.deepEqual(first.map((call) => call.maker).slice(0, 4), [out, out, out, other]);
        assert.equal(director.view.plan.maker["facts.md"], other);
        assert.equal(director.view.chat.filter(({ text }) => /takes over/.test(text)).length, 1);
        assert.equal(director.view.stuck.length, 0);
      });
    }
  },
  async "a key that stops working is not tried again, and a new one picks up where it broke"() {
    let dead = true;
    await live({ trouble: ({ step }) => (dead && step === "check" ? 401 : undefined) }, ["claude"], async (director, api) => {
      await untilReal(director, () => director.view.stuck.length);
      const [stuck] = director.view.stuck;
      assert.deepEqual([stuck.who, stuck.next, director.view.phase], ["review", null, "working"]);
      assert.equal(api.asked.filter((call) => call.step === "check").length, 1);
      assert.ok(director.papers["facts.md"].output);
      dead = false;
      director.connect(["claude"]);
      await untilReal(director, () => director.view.phase === "done");
      assert.equal(api.asked.filter((call) => call.step === "plan").length, 1);
      // Two first versions and one correction: nothing was made twice.
      assert.equal(api.asked.filter((call) => call.step === "make").length, 3);
    });
  },
  async "when nobody answers it waits, tries again by itself, and keeps what is done"() {
    let out = true;
    await live({ trouble: ({ step }) => (out && step === "merge" ? 503 : undefined) }, ["claude", "gemini"], async (director, api) => {
      await untilReal(director, () => director.view.stuck.length);
      assert.ok(director.view.stuck[0].next > Date.now());
      assert.equal(api.asked.filter((call) => call.step === "merge").length, 6);
      out = false;
      await untilReal(director, () => director.view.phase === "done");
      assert.equal(api.asked.filter((call) => call.step === "merge").length, 7);
      assert.equal(api.asked.filter((call) => call.step === "make").length, 3);
    }, { later: [0.3] });
  },
  async "a declined request is never taken to another maker"() {
    for (const maker of ["claude", "gpt"]) await live({ trouble: ({ step }) => (step === "make" ? "refuse" : undefined) }, [maker, "gemini"], async (director, api) => {
      await untilReal(director, () => director.view.stuck.length);
      await wait(100);
      assert.equal(director.view.stuck[0].next, null);
      assert.deepEqual(api.asked.filter((call) => call.step === "make").map((call) => call.maker), [maker]);
    });
  },
  async "another model picked on the board gets a stuck part going"() {
    await live({ trouble: ({ maker, step }) => (maker === "claude" && step === "make" ? 402 : undefined) }, ["claude"], async (director) => {
      await untilReal(director, () => director.view.stuck.length);
      assert.match(director.view.stuck[0].reason, /credit/);
      assert.ok(director.held("facts.md"));
      director.connected = ["claude", "gpt"];
      director.setTier("facts.md", "haiku", "gpt");
      await untilReal(director, () => director.view.phase === "done");
    });
  },
  async "stopping while something is stuck really stops"() {
    await live({ trouble: ({ step }) => (step === "make" ? 500 : undefined) }, ["claude"], async (director, api) => {
      await untilReal(director, () => director.view.stuck.length);
      void director.listen("stop");
      const { length } = api.asked;
      await wait(400);
      assert.deepEqual([director.view.stuck.length, director.view.phase, api.asked.length], [0, "idle", length]);
    }, { later: [0.2, 0.2] });
  },
  async "a server that goes away is waited for, not blamed on the maker"() {
    await live({}, ["claude", "gpt"], async (director, api) => {
      await untilReal(director, () => api.asked.some((call) => call.step === "make"));
      const { fetch } = globalThis;
      globalThis.fetch = (url, init) => (String(url).startsWith("/") ? Promise.reject(new TypeError("Failed to fetch")) : fetch(url, init));
      await untilReal(director, () => director.view.stuck.length);
      assert.match(director.view.stuck[0].reason, /server/);
      globalThis.fetch = fetch;
      void director.listen("try again");
      await untilReal(director, () => director.view.phase === "done");
      assert.deepEqual([...new Set(api.asked.map((call) => call.maker))], ["claude"]);
    });
  },
  "other makers count in their own way"() {
    const gpt = gptUse("gpt-6.2-sol", { input_tokens: 12_000, output_tokens: 500, input_tokens_details: { cached_tokens: 4000, cache_write_tokens: 7000 } });
    near(priceOf(gpt), (1000 * 2 + 4000 * 0.1 + 7000 * 2.5 + 500 * 10) / 1e6);
    near(priceOf(use("gpt-6.2-sol", 300_000, 1000)), (300_000 * 4 + 1000 * 15) / 1e6);
    near(priceOf(use("gpt-6.3-astra-2026-12-01", 1e5, 0)), 0.8);
    near(priceOf(geminiUse("gemini-helium", { total_input_tokens: 62, total_output_tokens: 171, total_thought_tokens: 297 })), (62 * 1.5 + 468 * 7.5) / 1e6);
  },
  async "each new maker does a whole job through the OpenAI dialect"() {
    for (const [maker, models] of [["deepseek", MODELS.deepseek], ["glm", MODELS.glm], ["other", { haiku: "llama3.2", sonnet: "llama3.2", opus: "llama3.2" }]]) {
      await live({}, [maker], async (director, api) => {
        await untilReal(director, () => director.view.phase === "done");
        const { spends } = director.view;
        assert.equal(spends.length, api.asked.length);
        assert.ok(api.asked.every((call) => call.maker === maker && Object.values(models).includes(call.model)));
        for (const { sent } of api.asked) {
          assert.deepEqual(sent.response_format, { type: "json_object" });
          assert.match(sent.messages[0].content, /JSON Schema:\n\{"type":"object"/);
          assert.equal(Boolean(sent.stream_options), maker !== "glm");
          if (maker === "other") assert.deepEqual([sent.max_tokens, sent.thinking, sent.reasoning_effort], [undefined, undefined, "none"]);
          else if (maker === "deepseek" && sent.thinking) assert.deepEqual(sent.thinking, { type: "disabled" });
          else assert.ok(["low", "high"].includes(sent.reasoning_effort));
        }
        assert.deepEqual([...new Set(api.seen.map((call) => call.key))], [`Bearer ${{ deepseek: "ds-test", glm: "zai-test", other: "own-test" }[maker]}`]);
        assert.ok(api.seen.every((call) => call.url.startsWith(`/${maker}/`) && !call.headers["openai-organization"]));
        assert.doesNotMatch(JSON.stringify(director.papers), /SECRET/);
        assert.ok(spends.every(({ uses }) => uses[0].input === 800 && uses[0].read === 200 && uses[0].output === 100 && !uses[0].partial));
        if (maker === "other") {
          assert.equal(spends[0].uses[0].model, "other:llama3.2");
          assert.equal(total(sum(spends), true, "en"), "$?");
        } else assert.ok(sum(spends).cost > 0 && !sum(spends).unknown.length);
      });
    }
  },
  async "a blank or wrong-shaped answer is asked again, fences and thinking are cut off"() {
    for (const [wrong, makes] of [["wrong", 4], ["blank", 4], ["fenced", 3], ["thinking", 3]]) {
      for (const maker of ["deepseek", "other"]) await live({ trouble: ({ step, nth }) => (step === "make" && nth === 0 ? wrong : undefined) }, [maker], async (director, api) => {
        await untilReal(director, () => director.view.phase === "done");
        assert.equal(api.asked.filter((call) => call.step === "make").length, makes, `${maker} ${wrong}`);
        assert.doesNotMatch(JSON.stringify(director.papers), /secret|```/i);
        assert.equal(director.view.spends.flatMap(({ uses }) => uses).length, api.asked.length);
      });
    }
  },
  "the schema check"() {
    const schema = { type: "object", properties: { a: { type: "string" }, b: { anyOf: [{ type: "string" }, { type: "null" }] }, c: { type: "array", items: { type: "number" } }, d: { type: "string", enum: ["x"] } }, required: ["a"], additionalProperties: false };
    assert.ok(fits({ a: "", b: null, c: [1], d: "x" }, schema));
    for (const bad of [null, [], {}, { a: 1 }, { a: "", e: 1 }, { a: "", c: ["1"] }, { a: "", d: "y" }, { a: "", b: 2 }, { a: "", constructor: 1 }]) assert.ok(!fits(bad, schema), JSON.stringify(bad));
    assert.equal(jsonOf('<think>{"a":0}', schema), null);
    assert.equal(jsonOf('Here: ```json\n{"a":"```"}\n``` done', schema), '{"a":"```"}');
  },
  "cached tokens sit inside the prompt, and new prices follow the list"() {
    const usage = { prompt_tokens: 10_000, completion_tokens: 500, prompt_tokens_details: { cached_tokens: 4000 } };
    near(priceOf(compatibleUse("deepseek-flash", usage)), (6000 * 0.3 + 4000 * 0.006 + 500 * 1.2) / 1e6);
    near(priceOf(compatibleUse("deepseek-v4-pro", { prompt_tokens: 10_000, completion_tokens: 500, prompt_cache_hit_tokens: 4000 })), (6000 * 1.32 + 4000 * 0.044 + 500 * 3.96) / 1e6);
    near(priceOf(compatibleUse("glm-5.3-flash", usage)), (6000 * 0.15 + 4000 * 0.03 + 500 * 0.5) / 1e6);
    near(priceOf(compatibleUse("glm-5.4", usage)), (6000 * 1.4 + 4000 * 0.26 + 500 * 4.4) / 1e6);
    assert.equal(priceOf(compatibleUse("other:deepseek-flash", usage)), null);
  },
  async "an address from the page is only used on your own computer, and each key goes to its own address"() {
    const api = await pretend();
    const post = async (body, headers) => (await (await fetch(api.here, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })).text());
    const keys = { other: "page-key" };
    const typed = { url: `${api.address}/other/v1`, model: "llama3.2" };
    const outside = { "x-forwarded-for": "203.0.113.9" };
    try {
      let answer = JSON.parse(await post({ step: "ready", keys, other: typed }, outside));
      assert.equal(answer.makers.other.live, false);
      await post({ step: "plan", ask: "x", maker: "other", keys, other: typed }, outside);
      assert.deepEqual([api.seen.filter((call) => call.url.startsWith("/other/")).length, api.asked.length], [0, 0]);
      assert.equal(JSON.parse(await post({ step: "ready", keys, other: { ...typed, url: "file:///etc/passwd" } })).makers.other.live, false);

      Object.assign(process.env, { FLOOR_SIX_OTHER_URL: `${api.address}/env/v1`, FLOOR_SIX_OTHER_KEY: "server-key", FLOOR_SIX_OTHER_MODEL: "llama3.2" });
      const toOther = () => api.seen.filter((call) => /^\/(env|other)\//.test(call.url)).splice(0).map((call) => [call.url.split("/")[1], call.key]);
      api.seen.length = 0;
      await post({ step: "ready", keys, other: typed }, outside);
      assert.deepEqual(toOther(), [["env", "Bearer server-key"]]);
      api.seen.length = 0;
      answer = JSON.parse(await post({ step: "ready", keys, other: typed }));
      assert.deepEqual(toOther(), [["other", "Bearer page-key"]]);
      assert.equal(answer.models.other.opus, "other:llama3.2");
      // No key typed means no key sent, not the server's one.
      api.seen.length = 0;
      await post({ step: "ready", other: typed });
      assert.deepEqual(toOther(), [["other", undefined]]);
      // A redirect could carry the key somewhere else.
      api.seen.length = 0;
      answer = JSON.parse(await post({ step: "ready", keys, other: { ...typed, url: `${api.address}/away/v1` } }));
      assert.deepEqual([answer.makers.other.live, toOther()], [false, []]);
      answer = JSON.parse(await post({ step: "ready", keys, other: { ...typed, model: "no-such" } }));
      assert.match(answer.makers.other.reason, /no model called no-such.*llama3\.2/);
      // Trying keys never asks a model to write anything.
      assert.equal(api.asked.length, 0);
    } finally {
      for (const name of ["FLOOR_SIX_OTHER_URL", "FLOOR_SIX_OTHER_KEY", "FLOOR_SIX_OTHER_MODEL"]) delete process.env[name];
      api.stop();
    }
  },
  async "a server of your own that does not know response_format is asked without it"() {
    await live({ trouble: ({ maker }) => (maker === "other" ? undefined : 500) }, ["other"], async () => {});
    let refused = 0;
    const api = await pretend({ trouble: () => (refused % 2 ? (refused++, undefined) : refused++ % 4 ? 422 : 400) });
    try {
      const director = office();
      director.setCrew(liveCrew);
      director.connect(["other"]);
      director.askFirst = false;
      void director.listen("Write a letter about the move");
      await untilReal(director, () => director.view.phase === "done");
      assert.ok(api.asked.some((call) => call.wrong === 422));
      assert.ok(api.asked.filter((call) => call.wrong).every(({ sent }) => sent.response_format && sent.stream_options));
      assert.ok(api.asked.filter((call) => !call.wrong).every(({ sent }) => !sent.response_format && !sent.stream_options && !sent.reasoning_effort));
      director.setCrew(director.script);
    } finally { api.stop(); }
  },
  async "what the new makers say when they will not answer"() {
    for (const [maker, trouble, words] of [["deepseek", 402, /credit/], ["deepseek", 401, /not accepted/], ["glm", { status: 429, code: "1113" }, /credit/], ["glm", "refuse", /declined/], ["deepseek", "refuse", /declined/], ["deepseek", "length", /stopped early \(length\)/]]) {
      await live({ trouble: ({ step }) => (step === "make" ? trouble : undefined) }, [maker], async (director) => {
        await untilReal(director, () => director.view.stuck.length);
        assert.match(director.view.stuck[0].reason, words);
      });
    }
  },
  async "no key leaves the server in a message, whoever echoes it"() {
    const secrets = { claude: "K-CLAUDE", gpt: "K-GPT", gemini: "K-GEMINI", deepseek: "K-DEEP", glm: "K-GLM", other: "K-OTH" };
    for (const status of [400, 422]) for (const maker of Object.keys(secrets)) {
      let echo = `bad key Bearer ${secrets[maker]} ${secrets[maker]} env-secret-1 Bearer someone-else`;
      const api = await pretend({ trouble: () => ({ status, message: echo }) });
      process.env.ZAI_API_KEY = "env-secret-1";
      try {
        const said = await (await fetch(api.here, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "plan", ask: "x", maker, keys: { [maker]: secrets[maker] }, other: { url: `${api.address}/other/v1`, model: "llama3.2" } }) })).text();
        assert.ok(api.asked.length && /"error"/.test(said), `${maker} ${said}`);
        assert.doesNotMatch(said, /K-[A-Z]{3}|env-secret|someone-else/, `${maker} ${status}`);
      } finally { delete process.env.ZAI_API_KEY; api.stop(); }
    }
    assert.equal(explain(new Error("x"), "gpt", "en").error.includes("x"), false);
  },
  async "a bad address is complained about, never swapped for the server's"() {
    const api = await pretend();
    Object.assign(process.env, { FLOOR_SIX_OTHER_URL: `${api.address}/env/v1`, FLOOR_SIX_OTHER_KEY: "server-key", FLOOR_SIX_OTHER_MODEL: "llama3.2" });
    const post = async (body, headers) => (await fetch(api.here, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })).text();
    try {
      for (const url of ["file:///etc/passwd", "ftp://example.com/v1", "", "not an address", 5]) {
        const other = { url, model: "llama3.2" };
        assert.match(JSON.parse(await post({ step: "ready", keys: { other: "page-key" }, other })).makers.other.reason, /not a web address/, String(url));
        assert.match(await post({ step: "plan", ask: "x", maker: "other", keys: { other: "page-key" }, other }), /not a web address/);
      }
      assert.deepEqual(api.seen.filter((call) => /^\/(env|other)\//.test(call.url)), []);
      // Passed on by a proxy or a tunnel means not from here.
      for (const header of ["x-real-ip", "forwarded", "x-forwarded-host", "cf-connecting-ip", "via", "x-forwarded-for"]) {
        assert.equal(JSON.parse(await post({ step: "ready" }, { [header]: "203.0.113.9" })).local, false, header);
        assert.deepEqual(JSON.parse(await post({ step: "models", other: { url: `${api.address}/other/v1` } }, { [header]: "a" })).models, []);
      }
      assert.ok(JSON.parse(await post({ step: "models", other: { url: `${api.address}/other/v1` } })).models.includes("llama3.2:latest"));
    } finally {
      for (const name of ["FLOOR_SIX_OTHER_URL", "FLOOR_SIX_OTHER_KEY", "FLOOR_SIX_OTHER_MODEL"]) delete process.env[name];
      api.stop();
    }
  },
  async "nothing listening, no room and no money are each called what they are"() {
    const api = await pretend();
    try {
      for (const [lang, words] of [["", /Is Ollama running/], ["?lang=vi", /Ollama đã bật chưa/]]) {
        const answer = await (await fetch(api.here + lang, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "ready", other: { url: "http://127.0.0.1:9/v1", model: "a" } }) })).json();
        assert.match(answer.makers.other.reason, words);
      }
    } finally { api.stop(); }
    for (const [maker, trouble, words] of [["other", "length", /ran out of room.*context length/], ["deepseek", { midway: { message: "Insufficient Balance" } }, /credit/], ["glm", { midway: { code: "1113", message: "x" } }, /credit/], ["other", { midway: { code: 402, message: "x" } }, /credit/]]) {
      await live({ trouble: ({ step }) => (step === "make" ? trouble : undefined) }, [maker], async (director) => {
        await untilReal(director, () => director.view.stuck.length);
        assert.match(director.view.stuck[0].reason, words);
      });
    }
  },
  "a closing think tag on its own hides what came before"() {
    const schema = { type: "object", properties: { a: { type: "string" } }, required: ["a"] };
    assert.equal(jsonOf('I could write {"a":1} here.</think>\n{"a":"yes"}', schema), '{"a":"yes"}');
    assert.equal(jsonOf('{"a":"</think>"}', schema), '{"a":"</think>"}');
  },
  async "Vietnamese chat calls the other maker by its Vietnamese name"() {
    const director = office();
    director.setCrew(liveCrew);
    director.connect(["gpt"]);
    void director.listen("dùng toàn hãng khác");
    assert.match(director.view.chat.at(-1).text, /Hãng khác/);
    director.connect(["gpt", "other"]);
    void director.listen("dùng toàn hãng khác");
    assert.match(director.view.chat.at(-1).text, /Hãng khác/);
    director.setCrew(director.script);
  },
  async "GLM without a list is asked for a word once, not on every page load"() {
    const api = await pretend({ noList: true });
    try {
      for (let i = 0; i < 3; i++) assert.equal((await (await fetch(api.here, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: "ready", keys: { glm: "once-key" } }) })).json()).makers.glm.live, true);
      assert.equal(api.seen.filter((call) => call.method === "POST" && call.url.startsWith("/glm/")).length, 1);
    } finally { api.stop(); }
  },
  "the new names are understood"() {
    for (const [said, maker] of [["use all deepseek", "deepseek"], ["dùng toàn glm", "glm"], ["all z.ai", "glm"], ["use all ollama", "other"], ["dùng toàn hãng khác", "other"], ["use all gpt", "gpt"]]) assert.equal(makerIn(said), maker, said);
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
