import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
const load = (path) => vite.ssrLoadModule(path);
const [{ schedule }, { coach, toJob }, { lesson, toPrompt }, { Director, FINAL }, { keepTime }] = await Promise.all(["/src/schedule.ts", "/src/own.ts", "/src/lesson.ts", "/src/director.ts", "/src/clock.ts"].map(load));
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

/** Turns the office clock until something is true. */
async function until(director, done) {
  for (let i = 0; i < 20000 && !done(); i++) { director.tick(0.1); await new Promise((go) => setImmediate(go)); }
  assert.ok(done(), `stuck while ${director.view.phase}`);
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
