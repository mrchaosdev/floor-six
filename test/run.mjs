import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { createServer as createHttp } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { counts, fakeApi, message } from "./fake.mjs";
import { passOn, startOffice } from "./office-rust.mjs";

const vite = await createServer({ root: fileURLToPath(new URL("..", import.meta.url)), server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
const load = (path) => vite.ssrLoadModule(path);
const [{ claudeUses: usesOf, explain, compatibleUse, geminiUse, gptUse }, { schedule }, { toJob }, { lesson, loadLesson }, { Director, FINAL, PREPARED }, { keepTime }, { MODELS, money, priceOf, sum }, { handle }, { connection, liveCrew }, { fromHash, planOf, toHash, toLink, waves }] = await Promise.all(["/src/server/engines.ts", "/src/team/schedule.ts", "/src/team/own.ts", "/src/content/lesson.ts", "/src/team/director/index.ts", "/src/team/clock.ts", "/src/team/cost.ts", "/src/server/server.ts", "/src/team/live.ts", "/src/team/share.ts"].map(load));
const [{ fits, jsonOf }, { makerIn }, { total }] = await Promise.all(["/src/server/check.ts", "/src/content/words.ts", "/src/team/cost.ts"].map(load));
const [{ scriptedJob, JOBS, SAMPLES }, { kindOfAsk, LIBRARY }, { readFacts, short }, { partPrompts, toPrompt }, { share, shareMoney }, { coach }, { LOOKS, OFFICE_VI, loadLook }, { skillFiles }] = await Promise.all(["/src/team/samples.ts", "/src/team/library/match.ts", "/src/team/library/facts.ts", "/src/content/prompts.ts", "/src/team/library/kit.ts", "/src/team/coach.ts", "/src/content/looks.ts", "/src/team/export/skill.ts"].map(load));
// The page fetches these a moment after it is drawn. Here they are there from the start.
const looks = await Promise.all([...Object.values(LOOKS), OFFICE_VI].map(loadLook));
await Promise.all([PREPARED.load(), loadLesson("en"), loadLesson("vi")]);
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

/** Turns the office clock until something is true. */
async function until(director, done) {
  for (let i = 0; i < 20000 && !done(); i++) { director.tick(0.1); await new Promise((go) => setImmediate(go)); }
  assert.ok(done(), `stuck while ${director.view.phase}`);
}
const use = (model, input, output, more) => ({ model, input, output, write: 0, writeLong: 0, read: 0, ...more });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

let sites = 0;
/** With FLOOR_OFFICE the same tests go through the office in the program of 3AM. */
const rust = process.env.FLOOR_OFFICE ? await startOffice(process.env.FLOOR_OFFICE) : null;
async function pretend(options) {
  const { api, asked, seen } = fakeApi(options);
  // Each pretend site looks like another caller, so the tests together do not hit the server's limit.
  const caller = `127.0.${++sites}.1`;
  const site = createHttp((request, response) => { Object.defineProperty(request.socket, "remoteAddress", { value: caller, configurable: true }); void (rust ? passOn(rust, caller, request, response) : handle(request, response)); });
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

/** The same wish in other words. The first five of each are the ones every kind has to know. */
const SAID = {
  party: ["Tổ chức sinh nhật cho 20 người", "tiec sinh nhat cho be 5 tuoi", "Lên kế hoạch tiệc tân gia cuối tuần này", "A birthday party for 20 people", "plan a small wedding for 150 guests", "lien hoan cuoi nam cho phong 12 nguoi", "BBQ with friends on Saturday"],
  move: ["Chuyển nhà vào cuối tháng", "chuyen nha sang quan 7", "Dọn sang phòng trọ mới", "Moving to a new apartment in June", "help me move house", "chuyển văn phòng cho 15 người"],
  shop: ["Mở quán cà phê nhỏ", "mo quan tra sua 100 trieu", "Khai trương tiệm hoa trước Tết", "Open a small coffee shop", "start a food truck business", "bán bánh mì vỉa hè buổi sáng, mở sạp nhỏ", "I want to open my own bakery"],
  trip: ["Đi Đà Lạt 3 ngày 2 đêm", "di da lat 3 ngay 4 nguoi", "Lên lịch trình du lịch Huế cho gia đình", "A trip to Rome for 5 days", "plan a weekend in Lisbon", "du lich phu quoc 4n3d", "Family vacation to Japan, 4 people", "đi đà lạt cuối tuần này với bạn gái"],
  study: ["Ôn thi IELTS trong 3 tháng", "hoc tieng anh moi ngay 30 phut", "Kế hoạch học tiếng Nhật từ đầu", "Study plan for my final exam", "learn Spanish in 6 months", "lộ trình học lập trình cho người mới", "luyen thi dai hoc mon toan"],
  cv: ["Viết CV xin việc kế toán", "tim viec lam marketing", "Chuẩn bị phỏng vấn vào thứ Hai", "Help me find a job as a nurse", "write my resume", "cover letter for a teaching position"],
  buy: ["Mua laptop dưới 20 triệu", "mua dien thoai cho me", "Chọn máy ảnh cho người mới", "Which laptop should I buy for $800", "help me choose a phone", "nên mua xe máy nào", "tư vấn điện thoại tầm 5 triệu"],
  social: ["Lịch đăng bài Facebook cho tiệm bánh 1 tháng", "noi dung tiktok cho quan an", "Viết 12 bài đăng cho fanpage", "A month of Instagram posts for my shop", "social media plan for a gym", "30 instagram posts for my flower shop"],
  report: ["Viết báo cáo về rác thải nhựa", "thuyet trinh 10 phut ve bien doi khi hau", "Làm slide giới thiệu dự án", "Write a report on electric cars", "a 15 minute presentation about sleep", "tiểu luận 10 trang về thương mại điện tử"],
  event: ["Tổ chức dã ngoại cho lớp 40 học sinh", "team building cho cong ty 50 nguoi", "Tổ chức hội thảo nhỏ cho 60 người", "Plan a class trip for 28 pupils", "organise a small event for 50 people", "hop lop sau 10 nam", "school trip to the museum"],
  budget: ["Lập ngân sách gia đình 25 triệu mỗi tháng", "quan ly chi tieu hang thang", "Tiết kiệm 5 triệu mỗi tháng", "Monthly budget for a family of 4", "help me save money", "chi tiêu cho hai vợ chồng lương 20 triệu"],
  website: ["Làm website cho tiệm hoa", "lam web cho quan ca phe", "Thiết kế trang web giới thiệu phòng khám", "A simple website for my bakery", "build a landing page for a yoga studio", "need a homepage for my business"],
  menu: ["Thực đơn cả tuần cho gia đình 4 người", "thuc don 7 ngay cho 2 nguoi", "Lên thực đơn hằng ngày cho cả nhà", "A weekly menu for a family of 4", "meal plan for two", "tuần này ăn gì trong tuần, 5 người"],
  letter: ["Viết email từ chối một khách hàng", "viet mail xin loi khach vi giao tre", "Soạn thư khiếu nại chung cư", "Write a difficult email to my boss", "draft a complaint letter to the shop", "reply to an angry customer", "viết email nhắc khách trả tiền"],
  quotes: ["So sánh 3 báo giá sửa nhà", "so sanh bao gia may lanh", "Xin báo giá in áo cho cả lớp", "Compare three quotes for a new roof", "get quotes for painting the house", "chọn báo giá nào hợp lý"],
  school: ["Tổ chức họp phụ huynh đầu năm", "hop phu huynh lop 3", "Chuẩn bị họp phụ huynh cho 40 người", "Plan a parents' meeting for my class", "parent-teacher evening for 25 people", "meeting with parents next week"],
  hire: ["Tuyển nhân viên phục vụ quán cà phê", "tuyen 2 nguoi ban hang", "Tuyển dụng kế toán lương 12 triệu", "Hire a barista for my coffee shop", "hiring two waiters", "recruit staff for a small shop"],
  health: ["Đi khám sức khỏe định kỳ", "kham tong quat cho bo me", "Khám sức khỏe đầu năm", "A yearly check-up", "prepare for my health check", "annual physical next month"],
  debt: ["Trả hết nợ 50 triệu trong 12 tháng", "ke hoach tra no", "Trả bớt nợ, mỗi tháng 3 triệu", "Pay off my credit card debt", "get out of debt", "pay back my student loan, $200 a month"],
  rent: ["Thuê nhà ở Hà Nội 6 triệu", "tim phong tro gan truong", "Thuê căn hộ cho 3 người", "Rent an apartment for two", "find a flat near work", "looking for a room to rent"],
  repair: ["Sửa nhà trước Tết, 80 triệu", "son lai nha", "Chống thấm mái nhà", "Renovate my kitchen", "paint the living room", "cải tạo căn hộ cũ", "sửa phòng tắm"],
  tet: ["Mua quà Tết cho 10 người, 5 triệu", "qua tet cho doi tac", "Chọn quà biếu Tết ông bà", "Tet gifts for 10 people", "gifts for Lunar New Year, $200"],
  read: ["Kế hoạch đọc 12 cuốn sách trong năm nay", "doc 6 cuon sach trong 3 thang", "Tập thói quen đọc sách", "A reading plan for 12 books", "read more books this year", "read 10 books in 6 months"],
  sell: ["Bán đồ cũ trong nhà", "thanh ly do cu truoc khi chuyen nha", "Bán xe máy cũ", "Sell my old furniture", "sell used clothes online", "plan a garage sale"],
  baby: ["Chuẩn bị đón em bé", "chuan bi do di sinh", "Sắp sinh con đầu lòng, 30 triệu", "Get ready for a baby", "pack my hospital bag", "we are having a baby in June", "đồ đi sinh cho mẹ và bé"],
};
const UNRELATED = ["Fix the login bug on the website", "Viết bài thơ tặng mẹ", "Write a poem about my birthday", "Dịch bài này sang tiếng Anh", "Mua bảo hiểm xe máy", "Mùa mưa trồng cây gì", "chuyện nhà hàng xóm", "Organise my photo library", "Find out why sales fell", "Trồng rau trên ban công", "mua quà sinh nhật cho mẹ", "case study for a hospital", "Research market size of tea", "Sửa vòi nước bị rò", "event handler does not run", "Teach my dog to sit", "", "???", "Kể tôi nghe về lịch sử Huế"];
const numberIn = (cell) => (/^[\d.,]+ (triệu|tỷ)$/.test(cell) ? Math.round(Number(cell.replace(/ .*/, "").replace(".", "").replace(",", ".")) * (cell.endsWith("tỷ") ? 1e9 : 1e6)) : /^[$€£]?[\d.,]+ ?(?:đ|%)?$/.test(cell) ? Number(cell.replace(/[^\d.,]/g, "").replace(/[.,](?=\d{3}(?:\D|$))/g, "").replace(",", ".")) : null);
/** Wherever a table has a total, the lines above it have to add up to it. */
function sumsOf(output, from) {
  if (output.type !== "table") return 0;
  const last = output.rows.at(-1);
  if (!/^(Tổng|Total)$/.test(last[0])) return 0;
  let seen = 0;
  last.forEach((cell, x) => {
    const values = output.rows.slice(0, -1).map((row) => numberIn(row[x]));
    if (!x || numberIn(cell) === null || values.some((value) => value === null) || /ví dụ|example/.test(output.title)) return;
    seen++;
    assert.ok(Math.abs(values.reduce((all, one) => all + one, 0) - numberIn(cell)) < 0.05, `${from}: ${values} is not ${cell}`);
  });
  return seen;
}
/** Everything that has to be true of a prepared job before anyone plays it. */
async function sound(ask, lang) {
  const job = await scriptedJob(ask, lang);
  const from = `${ask.slice(0, 60)} (${lang})`;
  assert.ok(job.tasks.length >= 3 && job.tasks.length <= 5, from);
  assert.equal(new Set(job.tasks.map(({ id }) => id)).size, job.tasks.length);
  assert.equal(new Set(job.tasks.map(({ file }) => file)).size, job.tasks.length);
  job.tasks.forEach((task, i) => task.needs.forEach((need) => assert.ok(job.tasks.slice(0, i).some(({ id }) => id === need), `${from}: ${task.id} needs ${need}`)));
  assert.ok(job.tasks.filter(({ needs }) => !needs.length).length >= 2, `${from}: nobody works side by side`);
  const kinds = { make1: "make", make2: "make" };
  assert.deepEqual(coach({ ask: ask.trim() || "x", parts: job.tasks.map(({ id, title, goal, who, needs }) => ({ id, title, goal, needs, kind: kinds[who] ?? who, type: "text" })) }, job.lang === "vi"), [], from);
  const slips = job.tasks.filter(({ slip }) => slip);
  assert.equal(slips.length, 1, from);
  const [{ slip, output }] = slips;
  const written = JSON.stringify(output);
  assert.ok(slip.note && slip.wrong !== slip.right && written.includes(slip.right) && !written.includes(slip.wrong), `${from}: ${slip.wrong} / ${slip.right}`);
  JSON.parse(written.replaceAll(slip.right, () => slip.wrong));
  assert.doesNotMatch(JSON.stringify(job), /undefined|NaN|Infinity|\[object|Not known|"Chưa rõ"|\bAPI\b|\u0000/, from);
  for (const { output: it } of job.tasks) if (it.type === "table") assert.ok(it.columns.length <= 4 && it.rows.every((row) => row.length === it.columns.length && row.every((cell) => typeof cell === "string")), `${from}: ${it.title}`);
  return job;
}
async function play(ask, setUp = () => {}) {
  const director = office();
  director.askFirst = false;
  setUp(director);
  // What the lead asks back is skipped, so she goes by what she assumes.
  void director.listen(ask).then(() => { if (director.view.back) void director.answerBack(); });
  await until(director, () => director.view.phase === "done");
  return director;
}

const tests = {
  "each kind is found however it is put, and nothing else is taken for one"() {
    for (const [kind, asks] of Object.entries(SAID)) for (const ask of asks) assert.equal(kindOfAsk(ask), kind, ask);
    assert.deepEqual(Object.keys(SAID).sort(), [...LIBRARY].sort());
    for (const ask of UNRELATED) assert.equal(kindOfAsk(ask), null, ask);
    for (const [ask, kind] of [["làm website bán hàng cho quán cafe mới mở", "website"], ["học tiếng Anh để xin việc", "study"], ["kế hoạch chi tiêu cho chuyến đi Đà Lạt", "trip"], ["Tiệc khai trương quán", "party"], ["mua laptop để học tiếng Anh", "buy"], ["slides about opening a shop", "report"], ["báo cáo về du lịch Huế", "report"]]) assert.equal(kindOfAsk(ask), kind, ask);
  },
  async "numbers, money and dates are read the way they were meant"() {
    const read = (ask, lang = /[à-ỹđ]/i.test(ask) ? "vi" : "en") => readFacts(ask, lang);
    for (const [ask, people] of [["tiệc cho 20 người", 20], ["hai mươi lăm khách", 25], ["mười người", 10], ["một trăm năm mươi khách", 150], ["20-30 người", 30], ["1.000 người", 1000], ["10 người lớn và 5 trẻ em", 15], ["2 adults and 3 kids", 5], ["a family of four", 4], ["twenty five guests", 25], ["10 bàn tiệc", undefined], ["một số khách", undefined], ["5 triệu mỗi người", undefined], ["sinh nhật 5 tuổi", undefined], ["mời 12 bạn", 12], ["12 close friends", 12]]) assert.equal(read(ask).people, people, ask);
    for (const [ask, value, sign, each = false] of [["10 triệu", 1e7, "đ"], ["1,5 triệu", 1.5e6, "đ"], ["1tr5", 1.5e6, "đ"], ["500k/người", 5e5, "đ", true], ["mỗi người 300k", 3e5, "đ", true], ["2 tỷ", 2e9, "đ"], ["5.000.000đ", 5e6, "đ"], ["$1,500", 1500, "$"], ["$2.5k", 2500, "$"], ["800 dollars", 800, "$"], ["€300 each", 300, "€", true], ["£40 per person", 40, "£", true], ["ngân sách 5 trieu", 5e6, "đ"], ["budget of 600", 600, ""]]) assert.deepEqual(read(ask).money, { value, sign, each }, ask);
    for (const ask of ["5 người", "a 5k run", "24/7", "budget for 4 people"]) assert.equal(read(ask).money, undefined, ask);
    for (const [ask, date] of [["thứ Bảy 18h", "thứ Bảy"], ["thứ ba này", "thứ ba"], ["ngày 20 tháng 11", "ngày 20 tháng 11"], ["thứ Bảy 20/12", "thứ Bảy 20/12"], ["on 5 May", "5 May"], ["next Saturday evening", "next Saturday evening"], ["support 24/7", undefined], ["mỗi ngày 2 giờ", undefined], ["trong 3 tháng", undefined]]) assert.equal(read(ask).date, date, ask);
    for (const [ask, time] of [["thứ Bảy 18h", "18h"], ["7 giờ tối", "7 giờ tối"], ["at 6:30 pm", "6:30 pm"], ["học 2h mỗi ngày", undefined], ["trong 3 giờ", undefined]]) assert.equal(read(ask).time, time, ask);
    for (const [ask, days] of [["3 ngày 2 đêm", 3], ["4n3d", 4], ["2 nights", 3], ["ba ngày", 3]]) assert.equal(read(ask).days, days, ask);
    assert.deepEqual(read("đám cưới 200 khách ngày 12/12 ngân sách 150 triệu").money, { value: 15e7, sign: "đ", each: false });
    const dates = (await scriptedJob("Chuyển nhà ngày 1/3/2095", "vi")).tasks[1].output.rows.map(([when]) => when);
    assert.deepEqual([dates[0], dates[1], dates[6]], ["Trước 4 tuần (1/2)", "Trước 3 tuần (8/2)", "Sau 1 ngày (2/3)"]);
    assert.match((await scriptedJob("Moving to a new flat on 5 May", "en")).tasks[1].output.rows[4][0], /\(4 May\)/);
    assert.equal(read("moving house on 6/5").day, undefined);
    assert.equal(read("ngày 31/2").day, undefined);
    assert.match((await scriptedJob("Viết CV xin việc kế toán", "vi")).tasks[2].goal, /vị trí kế toán,/);
    assert.deepEqual([read("6 tuần").weeks, read("in 3 months").weeks, read("mỗi ngày 30 phút").hours, read("2 hours a day").hours], [6, 12, 0.5, 2]);
  },
  "money and minutes are shared out without losing any"() {
    for (const total of [1, 7, 10, 99, 100, 150, 12.5, 333.33, 5e6, 1234567, 2e9]) assert.ok(Math.abs(shareMoney(total, [55, 15, 15, 15]).reduce((a, b) => a + b, 0) - total) < 1e-6, String(total));
    for (const total of [1, 2, 3, 7, 12, 30, 199]) assert.equal(share(total, [40, 30, 20, 10]).reduce((a, b) => a + b, 0), total);
  },
  async "every prepared job is sound in both languages, and its sums are right"() {
    for (const [kind, asks] of Object.entries(SAID)) {
      let sums = 0;
      for (const ask of asks) for (const lang of ["en", "vi"]) for (const { output } of (await sound(ask, lang)).tasks) sums += sumsOf(output, ask);
      for (const n of [1, 7, 20, 150]) for (const money of ["", ", 10 triệu", ", 333k mỗi người", ", $75", ", $12.5 each"]) for (const [ask, lang] of [[`${asks[0]} ${n} người ${n} ngày ${n} phút ${n} trang${money}`, "vi"], [`${asks[3]}, ${n} people, ${n} days, ${n} posts, ${n} minutes${money}`, "en"]]) {
        assert.equal(kindOfAsk(ask), kind, ask);
        for (const { output } of (await sound(ask, lang)).tasks) sums += sumsOf(output, ask);
      }
      if (["party", "trip", "budget", "report", "social", "study", "shop", "buy", "event"].includes(kind)) assert.ok(sums > 10, `${kind} has no sums`);
    }
    for (const n of [7, 20, 150]) {
      const cells = (job, id) => job.tasks.find((task) => task.id === id).output.rows.map((row) => row.map((cell) => numberIn(cell)));
      assert.deepEqual(cells(await scriptedJob(`Birthday party for ${n} people`, "en"), "shopping").map((row) => row[2]), [n, n * 4, n * 3, n, Math.ceil((n * 11) / 10)]);
      const adults = Math.ceil(n / 10);
      assert.deepEqual(cells(await scriptedJob(`Dã ngoại cho ${n} học sinh`, "vi"), "groups").map((row) => row[2]), [adults, adults, n + adults, Math.ceil(((n + adults) * 11) / 10)]);
      const trip = await scriptedJob(`A trip to Rome for 5 days, ${n} people`, "en");
      assert.deepEqual(trip.tasks.find(({ id }) => id === "cost").output.rows.slice(0, 3).map((row) => numberIn(row[1].split("= ")[1])), [n * 2, 4 * Math.ceil(n / 2), 5 * n * 3]);
    }
  },
  async "every prepared job runs to the end, and the slip is caught and put right"() {
    for (const [kind, asks] of Object.entries(SAID)) for (const [ask, lang] of [[asks[0], "vi"], [asks[3], "en"]]) {
      const director = await play(ask);
      const { job } = director.view.plan;
      assert.equal(job.lang, lang);
      const task = (await scriptedJob(ask, lang)).tasks.find(({ slip }) => slip);
      const bad = director.view.lines.filter((line) => line.kind === "bad");
      assert.equal(bad.length, 1, `${kind}: ${bad.map(({ text }) => text)}`);
      assert.ok(bad[0].text.startsWith(task.file), kind);
      const written = JSON.stringify(director.papers[task.id].output);
      assert.ok(written.includes(task.slip.right) && !written.includes(task.slip.wrong), kind);
      const { summary, review } = director.papers[FINAL].output;
      assert.doesNotMatch(summary, /không có AI nào viết|No AI wrote it/, "the label on the paper says so");
      assert.ok(review.length && !/\{\w+\}/.test(JSON.stringify([job, director.papers[FINAL].output])), kind);
      const away = await play(ask, (it) => it.setHired("review", false));
      assert.ok(JSON.stringify(away.papers[task.id].output).includes(task.slip.wrong), kind);
    }
  },
  async "a job nobody prepared for gets paper made from its own words"() {
    for (const ask of UNRELATED.slice(0, 12)) for (const lang of ["en", "vi"]) {
      const job = await sound(ask, lang);
      assert.ok(JSON.stringify(job.tasks.map(({ output }) => output)).includes(JSON.stringify(short(ask, 70)).slice(1, -1)), ask);
    }
    const first = async (ask) => (await scriptedJob(ask, "en")).tasks[1].file;
    assert.deepEqual(await Promise.all(["Write a poem for mum", "Should I quit or stay", "Build an app for my notes", "Why is my car making noise", "Grow herbs"].map(first)), ["draft.md", "compare.csv", "first-version.csv", "causes.csv", "one-page.md"]);
    const director = await play("Trồng rau trên ban công, 2 triệu, trong 6 tuần");
    assert.match(JSON.stringify(director.papers), /2 triệu"/);
    assert.equal(director.view.lines.filter(({ kind }) => kind === "bad").length, 1);
    assert.equal((await scriptedJob("trong rau tren ban cong cho gia dinh", "en")).lang, "vi");
  },
  async "strange and very long requests do no harm"() {
    const odd = ['"}],"rows":[["x', "$& $1 $$ $` $'", "<img src=x onerror=alert(1)>", "\\u0000 \\ \\n", "🎂🎂🎂", "{gather} {lead} {nobody}", "\n\n\t", "ß İ ﬁ ǆ", "a".repeat(5000), "dài ".repeat(3000), "9".repeat(400), "[\"Total\",\"\",\"12\"]", "8:00 đến 18:00 8:00 to 20:00", "0 people 0 days $0 0 posts"];
    for (const [kind, asks] of Object.entries(SAID)) for (const strange of odd) {
      const ask = `${asks[0]} ${strange}`;
      if (kindOfAsk(ask) === kind) await sound(ask, "vi");
    }
    for (const ask of odd) await sound(ask, "en");
    for (const ask of [`Birthday party ${odd[0]} ${odd[1]}`, `Tiệc sinh nhật ${odd[9]}`, odd[1]]) await play(ask);
    const begin = Date.now();
    for (const text of ["1 ".repeat(6000), "mot hai ba ".repeat(4000), "mua ".repeat(5000), "di a b c ".repeat(3000), " ".repeat(50_000)]) await scriptedJob(text, "vi");
    assert.ok(Date.now() - begin < 1500, "too slow");
  },
  async "a plan of your own gets sheets laid out from its titles and goals"() {
    const own = (goal, type, title = "Survey") => ({ ask: "Mở quán", parts: [{ id: "own-1", title, goal, kind: "gather", type, needs: [] }, { id: "own-2", title: "Other", goal: "3 lines", kind: "make", type: "text", needs: ["own-1"] }] });
    const run = async (plan, lang) => { const director = office(); void director.lead(toJob(plan, lang), true); await until(director, () => director.view.phase === "done"); return director; };
    let director = await run(own("5 places, with price and size", "table"), "en");
    assert.deepEqual(director.papers["own-1"].output.columns, ["#", "Item", "Where", "Price", "Size"].slice(0, 5));
    assert.equal(director.papers["own-1"].output.rows.length, 5);
    assert.match(director.papers["own-2"].output.body, /survey\.csv/);
    director = await run(own("Đủ 20 tên, ghi rõ ai kiêng món gì", "table", "Danh sách khách"), "vi");
    assert.deepEqual([director.papers["own-1"].output.columns, director.papers["own-1"].output.rows.length], [["#", "Tên", "Kiêng gì"], 20]);
    for (const type of ["text", "table", "poster", "page"]) for (const [goal, lang] of [["Looks nice", "en"], ["Phải đẹp", "vi"]]) {
      director = await run(own(goal, type), lang);
      const bad = director.view.lines.filter(({ kind }) => kind === "bad");
      assert.equal(bad.length, 1, `${type} ${goal}`);
      assert.match(bad[0].text, /Try: “.+”|Thử: “.+”/);
      assert.ok(director.papers[FINAL].output.review.length === 1);
      assert.doesNotMatch(JSON.stringify(director.papers), /\bAPI\b|undefined/);
    }
    for (const type of ["text", "table", "poster", "page"]) {
      director = await run(own("", type), "en");
      assert.match(director.papers[FINAL].output.review[0], /No goal to check it against\. Try: “.+”/);
    }
    for (const strange of ['"}] $& $1', "<b>", "🎂".repeat(60), "…"]) await run(own(strange, "table", strange), "vi");
  },
  async "the copied plan works in one chat, in many chats and with agents"() {
    for (const [ask, lang] of [["Tổ chức sinh nhật cho 20 người", "vi"], ["A trip to Rome for 5 days", "en"]]) {
      const { tasks, ...rest } = await scriptedJob(ask, lang);
      const job = { ...rest, tasks };
      const whole = toPrompt({ job }, true);
      for (const { title, goal, file } of tasks) for (const part of [title, goal, file]) assert.ok(whole.includes(part), part);
      for (const part of [ask, ...job.assumed]) assert.ok(whole.includes(part));
      assert.match(whole, /KIỂM TRA PHẦN 1|CHECK OF PART 1/);
      const { name, files } = skillFiles({ job, maker: { [job.tasks[0].id]: "claude" }, tier: { [job.tasks[0].id]: "haiku" } }, true);
      assert.match(name, /^[a-z0-9-]+$/);
      assert.equal(Object.keys(files).length, job.tasks.length + 2);
      const skill = files[`.claude/skills/${name}/SKILL.md`];
      for (const [i, task] of job.tasks.entries()) {
        const agent = files[`.claude/agents/${name}-${i + 1}.md`];
        assert.match(agent, new RegExp(`^---\nname: ${name}-${i + 1}\ndescription: ".+"\ntools: `));
        assert.ok(agent.includes(task.file) && skill.includes(`\`${name}-${i + 1}\` -> \`${task.file}\``), task.id);
        // Nobody begins before what they read is there.
        for (const need of task.needs) assert.ok(skill.indexOf(`\`${name}-${i + 1}\``) > skill.indexOf(`\`${name}-${job.tasks.findIndex(({ id }) => id === need) + 1}\``), `${task.id} after ${need}`);
      }
      assert.match(files[`.claude/agents/${name}-1.md`], /\nmodel: haiku\n/);
      assert.doesNotMatch(JSON.stringify(files), /undefined|\[object/);
      assert.ok(!Object.keys(skillFiles({ job }, false).files).some((file) => file.endsWith("-check.md")));
      assert.doesNotMatch(toPrompt({ job }, false), /KIỂM TRA PHẦN|CHECK OF PART|Bước 4|Step 4/);
      const prompts = partPrompts({ job });
      assert.deepEqual(prompts.map(({ kind }) => kind), [...tasks.map(() => "part"), "check", "merge"]);
      tasks.forEach((task, i) => {
        const { text, needs } = prompts[i];
        assert.deepEqual(needs, task.needs.map((id) => tasks.find((other) => other.id === id).file));
        assert.ok(text.includes(ask) && text.includes(task.goal));
        for (const other of tasks) assert.equal(text.includes(`--- ${other.file}:`), needs.includes(other.file));
      });
      for (const { text } of prompts.slice(-2)) for (const { file } of tasks) assert.ok(text.includes(`--- ${file}:`));
    }
    for (const lang of ["en", "vi"]) {
      const job = toJob(lesson(lang).own.sample, lang);
      assert.match(toPrompt({ job }, true), /a matter of taste|khó kiểm tra/);
      assert.match(partPrompts({ job })[2].text, /not given|chưa ghi/);
    }
  },
  async "a new job after an old one is a new job, a change is still a change"() {
    const director = await play("Tổ chức sinh nhật cho 20 người");
    const first = director.view.job;
    void director.listen("đổi thiệp thành màu xanh lá");
    await until(director, () => director.view.phase === "done" && director.papers.invite.output.background === "#2f9d5c");
    assert.equal(director.view.job, first);
    void director.listen("Make a simple website for my bakery");
    await until(director, () => director.view.job > first && director.view.phase === "done");
    assert.ok(director.papers.page);
    assert.ok(JOBS.length === 3);
  },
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
  async "at the limit for a job nobody calls a model again until you say yes"() {
    const { readCap, amountOf, spentOn } = await load("/src/team/cap.ts");
    assert.deepEqual([null, "0", "0.5", "-1", "x", "", "99999"].map(readCap), [1, null, 0.5, 1, 1, 1, 1]);
    assert.deepEqual(["0,5", " 2 ", "0", "x", "", "-1", "1e9"].map(amountOf), [0.5, 2, null, null, null, null, null]);
    await live({}, ["claude"], async (director, api) => {
      const spent = () => spentOn(director.view.spends, director.view.job);
      director.setCap(0.004);
      await untilReal(director, () => director.view.stuck.some(({ capped }) => capped));
      await wait(300);
      const { length } = api.asked;
      assert.ok(spent() >= 0.004 && director.view.phase !== "done");
      // Trying again is no yes, and neither is the network coming back.
      director.retry();
      void director.listen("try again");
      await wait(300);
      assert.equal(api.asked.length, length);
      assert.ok(director.view.stuck.every(({ next }) => next === null));
      // A remark to the lead would cost money too.
      void director.listen("what is a good colour for it?");
      await wait(200);
      assert.equal(api.asked.length, length);
      void director.listen("yes");
      await untilReal(director, () => api.asked.length > length);
      director.setCap(null);
      await untilReal(director, () => director.view.phase === "done");
      assert.equal(director.view.stuck.length, 0);
    });
  },
  async "what a job may cost is said before, and the real number of calls lies in between"() {
    const { forecast } = await load("/src/team/cap.ts");
    const { MAKERS } = await load("/src/team/staff.ts");
    for (const maker of MAKERS.filter((one) => one !== "other")) await live({}, [maker], async (director, api) => {
      await untilReal(director, () => director.view.plan);
      const { low, high, calls, unknown } = forecast(director.view.plan, director.view);
      assert.ok(low > 0 && low < high && !unknown, maker);
      await untilReal(director, () => director.view.phase === "done");
      const made = api.asked.filter(({ step }) => step !== "plan").length;
      assert.ok(calls[0] <= made && made <= calls[1], `${maker}: ${calls} and ${made}`);
      const real = director.view.spends.filter(({ step }) => step !== "plan").flatMap(({ uses }) => uses).reduce((all, one) => all + priceOf(one), 0);
      console.log(`     ${maker}: ${low.toFixed(4)} to ${high.toFixed(4)}, the pretend maker charged ${real.toFixed(4)} for ${made} calls`);
    });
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
  async "a key without the big model works with the next smaller one"() {
    // What Google says to a free key that asks for the large model.
    const not = { status: 429, message: "You exceeded your current quota, please check your plan and billing details.\n* Quota exceeded for metric: free_tier_requests, limit: 0, model: gemini-4-carbon\nPlease retry in 9s." };
    await live({ trouble: ({ model }) => (model === "gemini-4-carbon" ? not : undefined) }, ["gemini"], async (director, api) => {
      await untilReal(director, () => director.view.phase === "done");
      // Once to find out, and never again in this job.
      assert.equal(api.asked.filter(({ model }) => model === "gemini-4-carbon").length, 1);
      assert.equal(director.view.models.lead, "sonnet");
      assert.equal(director.view.chat.filter(({ text }) => text.includes("gemini-helium")).length, 1);
      assert.ok(Object.values(director.view.plan.tier).every((tier) => tier !== "opus"));
      // Another key may have it.
      director.connect(["gemini"]);
      assert.equal(director.view.models.lead, "opus");
    });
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
  async "each round of the checking game can be won"() {
    const { checker } = await load("/src/content/checker.ts");
    for (const lang of ["en", "vi"]) {
      const { rounds } = checker(lang);
      assert.ok(rounds.some(({ wrong }) => wrong === null), "sometimes nothing is wrong");
      for (const { wrong, proof, source, draft } of rounds) {
        assert.ok(wrong === null || draft[1][wrong]);
        assert.ok(proof === null || source[1][proof]);
      }
    }
  },
  async "past jobs keep the newest fifty, one of each, and nothing broken"() {
    const store = new Map();
    const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => { if (value.length > 10000) throw Error("full"); store.set(key, value); } } });
    try {
      const { keepJob, pastJobs, dropJob, lostJobs } = await load("/src/team/past.ts");
      const job = (at, more) => ({ ask: `Job ${at}`, lang: "vi", real: false, at, final: { type: "final", title: "T", summary: "S", review: [] }, parts: [], prompt: "P", steps: [], ...more });
      for (let at = 1; at <= 52; at++) keepJob(job(at));
      keepJob(job(52, { ask: "Changed" }));
      assert.deepEqual(pastJobs().map(({ at }) => at), Array.from({ length: 50 }, (_, i) => 52 - i));
      assert.equal(lostJobs(), 0);
      assert.equal(pastJobs()[0].ask, "Changed");
      dropJob(52);
      assert.equal(pastJobs()[0].at, 51);
      keepJob(job(53, { prompt: "x".repeat(9000) }));
      assert.equal(pastJobs()[0].at, 53, "a full store drops the oldest, not the new one");
      assert.ok(pastJobs().length < 49);
      assert.equal(lostJobs(), 50 - pastJobs().length, "and it is known how many went");
      dropJob(53);
      assert.equal(lostJobs(), 0, "there is room again");
      const [key] = store.keys();
      store.set(key, JSON.stringify([null, { ask: 1 }, job(1, { parts: [{ file: "a" }] }), job(2)]));
      assert.deepEqual(pastJobs().map(({ at }) => at), [2]);
      store.set(key, "{oops");
      assert.deepEqual(pastJobs(), []);
    } finally { if (old) Object.defineProperty(globalThis, "localStorage", old); else delete globalThis.localStorage; }
  },
  async "Vietnamese is heard without its accents, and prices follow"() {
    const { langOf } = await load("/src/content/words.ts");
    const { money } = await load("/src/team/outputs.ts");
    for (const text of ["to chuc sinh nhat cho 20 nguoi", "viet cv xin viec", "di du lich Da Lat 3 ngay", "mo quan ca phe"]) assert.equal(langOf(text), "vi", text);
    for (const text of ["Plan a birthday for 20 people", "Open my bakery on Saturday", "Write my CV", "Move the team to a new office"]) assert.equal(langOf(text), "en", text);
    assert.equal(money(15000, true), "15.000 đ");
    assert.equal(money(1200, false), "$1200");
  },
  async "a result can be filled in, and only where you write"() {
    const { blanks, pieces, write } = await load("/src/team/fill.ts");
    assert.deepEqual(pieces("Ngày … lúc … nhé"), ["Ngày ", "…", " lúc ", "…", " nhé"]);
    const made = await scriptedJob("Tổ chức sinh nhật cho 20 người, 5 triệu", "vi");
    const job = { ask: made.ask, lang: "vi", real: false, at: 1, final: made.final, parts: made.tasks.map(({ file, output }) => ({ file, output })), prompt: "p", steps: [] };
    const before = JSON.stringify(job);
    const all = blanks(job);
    assert.ok(all > 10);
    const at = job.parts.findIndex(({ output }) => output.type === "table" && output.rows[0].includes("…"));
    const cell = job.parts[at].output.rows[0].indexOf("…");
    const next = write(job, ["parts", at, "output", "rows", 0, cell], "Lan");
    assert.equal(blanks(next), all - 1);
    assert.equal(next.parts[at].output.rows[0][cell], "Lan");
    assert.equal(next.edited, true);
    assert.deepEqual(next.parts[at].output.rows[1], job.parts[at].output.rows[1]);
    const letter = write(job, ["final", "summary"], "Câu mới", 1).final.summary.split("\n\n");
    assert.deepEqual(letter, made.final.summary.split("\n\n").with(1, "Câu mới"));
    assert.equal(JSON.stringify(job), before);
  },
  async "what you wrote survives an emptied paragraph, a change afterwards and somebody going home"() {
    const { pieces, tidy, write } = await load("/src/team/fill.ts");
    const job = tidy({ ask: "a", lang: "en", real: false, at: 1, final: { type: "final", title: "T", summary: "One\n\n\nTwo\n\nThree", review: [] }, parts: [], prompt: "", steps: [] });
    const gone = write(job, ["final", "summary"], "", 1);
    assert.equal(write(gone, ["final", "summary"], "New", 1).final.summary, "One\n\nNew\n\nThree");
    assert.equal(write(gone, ["final", "summary"], "Last", 2).final.summary.split("\n\n").at(-1), "Last");
    assert.deepEqual(pieces("… ghi địa chỉ. Ai gửi"), ["", "… ghi địa chỉ", ". Ai gửi"]);

    const director = office();
    void director.listen("Tổ chức sinh nhật cho 20 người, 5 triệu");
    // Sent home while the lead is still splitting: the job goes on.
    assert.equal(director.view.plan, null);
    director.setHired("review", false);
    await until(director, () => director.view.phase === "asking");
    assert.match(director.view.plan.job.ask, /20 người/);
    director.setHired("review", true);
    await until(director, () => director.view.phase === "asking");
    director.approve();
    const done = () => Object.entries(director.view.plan?.status ?? {}).filter(([, status]) => status === "done").map(([id]) => id);
    await until(director, () => done().length >= 2);
    const had = done();
    director.setHired("review", false);
    await until(director, () => director.view.phase === "asking");
    assert.ok(had.every((id) => done().includes(id)));
    director.approve();
    await until(director, () => director.view.phase === "done");
    const paper = director.papers[FINAL];
    Object.assign(paper, { output: { ...paper.output, title: "Sinh nhật bé Na" }, mine: true });
    void director.listen("đổi màu thiệp thành xanh dương");
    await until(director, () => director.view.phase !== "done");
    await until(director, () => director.view.phase === "done");
    assert.equal(director.papers[FINAL].output.title, "Sinh nhật bé Na");
    assert.ok(Object.values(director.papers).some(({ output }) => output.background === "#2f55c4"));
  },
  async "the look and the language you picked survive a reload"() {
    const store = new Map();
    const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } });
    try {
      const { chooseLook, firstLook, lookOf } = await load("/src/content/looks.ts");
      const usual = firstLook();
      const opens = () => { const { id, lang } = firstLook(); return lookOf(id, lang); };
      for (const look of [lookOf("office", "vi"), lookOf("office", "en"), lookOf("farm", "vi")]) { chooseLook(look); assert.equal(opens(), look); }
      for (const wrong of ["{", "null", "4", '{"id":"moon","lang":"vi"}', '{"id":"office","lang":"fr"}']) { store.set("floor-six:look", wrong); assert.equal(firstLook(), usual); }
    } finally {
      if (old) Object.defineProperty(globalThis, "localStorage", old); else delete globalThis.localStorage;
    }
  },
  async "a job cut off by a reload goes on where it was"() {
    const { isKept } = await load("/src/team/kept.ts");
    const doneOf = (director) => Object.values(director.view.plan?.status ?? {}).filter((status) => status === "done").length;
    // What the browser gives back is a copy, not the same object.
    const reload = (director) => { const kept = JSON.parse(JSON.stringify(director.unfinished())); assert.ok(isKept(kept)); return [office(), kept]; };
    const own = toJob({ ask: "Dọn nhà", parts: [{ id: "own-1", title: "Phòng", goal: "Đủ phòng", kind: "gather", type: "text", needs: [] }, { id: "own-2", title: "Chia", goal: "Ai cũng có việc", kind: "make", type: "text", needs: ["own-1"] }] }, "vi");
    for (const [name, begin] of [["sample", (it) => it.listen("Open my bakery on Saturday")], ["library", (it) => it.listen("Tổ chức sinh nhật cho 20 người, 5 triệu")], ["own", (it) => it.lead(own)]]) {
      const first = office();
      assert.equal(first.unfinished(), null);
      void begin(first);
      await until(first, () => first.view.phase === "asking");
      // Closed before your yes: it asks again.
      const [asked, waiting] = reload(first);
      void asked.resume(waiting);
      await until(asked, () => asked.view.phase === "asking");
      asked.approve();
      await until(asked, () => doneOf(asked) >= 1);
      // Closed halfway: what is done stays, and nobody makes it twice.
      const [second, half] = reload(asked);
      const had = Object.keys(half.done);
      assert.ok(had.length && had.length < half.job.tasks.length + 1, name);
      const made = [];
      const make = second.crew.make;
      second.crew.make = (brief, ...rest) => { made.push(brief.task.id); return make(brief, ...rest); };
      void second.resume(half);
      await until(second, () => second.view.phase === "done");
      assert.ok(!made.some((id) => had.includes(id)), `${name} made ${made} again`);
      assert.deepEqual([...new Set([...had, ...made])].sort(), half.job.tasks.map(({ id }) => id).sort());
      // The same result as without a break.
      const whole = office();
      void begin(whole);
      await until(whole, () => whole.view.phase === "asking");
      whole.approve();
      await until(whole, () => whole.view.phase === "done");
      for (const id of [...half.job.tasks.map((task) => task.id), FINAL]) assert.deepEqual(second.papers[id].output, whole.papers[id].output, `${name} ${id}`);
      assert.equal(second.unfinished(), null);
      // Numbers can still be changed afterwards.
      if (name === "library") {
        void second.listen("thêm 5 khách");
        await until(second, () => second.view.phase === "asking");
        assert.match(second.view.plan.job.ask, /25 người/);
      }
    }
    // Changed by hand or from another version: never on the floor.
    const it = office();
    void it.listen("Open my bakery on Saturday");
    await until(it, () => it.view.phase === "asking");
    const good = JSON.parse(JSON.stringify(it.unfinished()));
    const bad = (change) => { const copy = structuredClone(good); change(copy); return copy; };
    for (const wrong of [null, {}, [], "x", bad((k) => { k.version = 2; }), bad((k) => { k.job.tasks = []; }), bad((k) => { k.job.tasks[0].needs = ["rush"]; }), bad((k) => { k.job.tasks[0].needs = ["gone"]; }), bad((k) => { k.job.tasks[1].id = k.job.tasks[0].id; }), bad((k) => { k.job.tasks[0].who = "boss"; }), bad((k) => { k.done = { street: 4 }; }), bad((k) => { k.look = "moon"; })]) assert.equal(isKept(wrong), false);
  },
  async "a change in the free version is worked in everywhere, or kept for later, and never costs the job"() {
    const { revise, answerTo } = await load("/src/team/revise.ts");
    const { kindOfAsk } = await load("/src/team/library/match.ts");
    const ask = "Tổ chức sinh nhật cho 20 người, 5 triệu";
    for (const [change, becomes] of [
      ["tăng lên 30 khách", "Tổ chức sinh nhật cho 30 người, 5 triệu"], ["đổi 20 thành 30 khách", "Tổ chức sinh nhật cho 30 người, 5 triệu"], ["đổi 5 triệu thành 8 triệu", "Tổ chức sinh nhật cho 20 người, 8 triệu"],
      ["15tr thôi", "Tổ chức sinh nhật cho 20 người, 15tr"], ["đổi sinh nhật thành tất niên", "Tổ chức tất niên cho 20 người, 5 triệu"], ["thêm món chay", null], ["đổi thiệp thành màu xanh lá", null], ["đổi 2 thành 3", null],
    ]) assert.equal(revise(ask, change)?.ask ?? null, becomes, change);
    const nha = "Tổ chức sinh nhật cho 30 người, 5 triệu";
    for (const [from, change, becomes] of [
      [nha, "thêm 5 khách", "Tổ chức sinh nhật cho 35 người, 5 triệu"], [nha, "tăng 5 người nữa", "Tổ chức sinh nhật cho 35 người, 5 triệu"], [nha, "bớt 10 khách", "Tổ chức sinh nhật cho 20 người, 5 triệu"],
      [nha, "bớt 1 triệu", "Tổ chức sinh nhật cho 30 người, 4 triệu"], [nha, "thêm 1,5 triệu", "Tổ chức sinh nhật cho 30 người, 6,5 triệu"], [nha, "giảm xuống 3 triệu", "Tổ chức sinh nhật cho 30 người, 3 triệu"], [nha, "chỉ 25 người thôi", "Tổ chức sinh nhật cho 25 người, 5 triệu"],
      [nha, "thêm 2 người phục vụ", null], [nha, "mỗi người 100k", null], [nha, "thêm 500k", null], [nha, "bớt 40 người", null], [nha, "Nấu cơm cho 4 người 200k", null], [nha, "trong 3 ngày", null],
      ["Đi Đà Lạt 3 ngày, 2 người, 4 triệu", "ở thêm 1 ngày", "Đi Đà Lạt 4 ngày, 2 người, 4 triệu"], ["Sinh nhật cho mẹ", "20 khách", "Sinh nhật cho mẹ, 20 khách"], ["Sinh nhật cho mẹ", "thêm 20 khách", null],
      ["Plan a birthday for 20 people with $300", "add $50", "Plan a birthday for 20 people with $350"], ["Plan a birthday for 20 people with $300", "make it 25 people", "Plan a birthday for 25 people with $300"], ["Plan a birthday for 20 people with $300", "5 more guests", "Plan a birthday for 25 people with $300"],
    ]) assert.equal(revise(from, change)?.ask ?? null, becomes, change);
    for (const [text, kind] of [["Chia lương 12 triệu cho cả tháng", "budget"], ["Lương 15tr, muốn tiết kiệm 3tr", "budget"], ["Đi Nha Trang 2 người lớn 2 trẻ em 10 triệu 4 ngày", "trip"], ["hoc lai xe oto", "study"]]) assert.equal(kindOfAsk(text), kind, text);
    for (const text of ["AI agent là gì?", "Có mất tiền không?", "What is an agent?", "Hôm nay ăn gì?"]) assert.ok(answerTo(text, "vi") && !answerTo(text, "vi").includes("?"), text);
    for (const text of ["Do a cleaning plan for my flat", "Can you write a poem for my mother?", "Mua laptop nào dưới 20 triệu?", "Viết thư cho cô giáo", "Plan a birthday for 20 people"]) assert.equal(answerTo(text, "vi"), null, text);

    const director = office();
    director.askFirst = false;
    void director.listen(ask);
    await until(director, () => director.view.phase === "done");
    const first = director.view.job;
    await director.listen("thêm món chay");
    assert.equal(director.view.phase, "done", "a wish does not cost the result");
    assert.match(director.view.plan.job.ask, /thêm món chay/);
    assert.match(toPrompt(director.view.plan, true), /thêm món chay/);
    await director.listen("AI agent là gì?");
    await director.listen("thêm quỹ du lịch");
    assert.equal(director.view.phase, "done");
    void director.listen("tăng lên 30 khách");
    await until(director, () => director.view.phase !== "done");
    await until(director, () => director.view.phase === "done");
    assert.equal(director.view.job, first, "still the same job");
    assert.match(director.view.plan.job.ask, /30 người/);
    assert.doesNotMatch(JSON.stringify(director.papers), /20 (?:người|khách|phần)/);
    assert.match(JSON.stringify(director.papers), /Kiêng/, "still a party, whatever was wished for");
    await director.listen("Viết thơ tặng mẹ");
    assert.equal(director.view.back.kind, "none", "nothing is prepared for that");
    void director.answerBack();
    await until(director, () => director.view.job > first && director.view.phase === "working");
    const second = director.view.job;
    await director.listen("Đi Huế 5 ngày 3 người");
    assert.equal(director.view.job, second, "unfinished work is not dropped for another job");
    assert.match(answerTo("bánh bao nhiêu tiền?", "vi"), /chưa trả lời được/);
  },
  async "a word changed in a sample or in your own plan is changed all over"() {
    const director = await play("Open my bakery on Saturday");
    void director.listen("change Saturday to Sunday");
    await until(director, () => director.view.phase !== "done");
    await until(director, () => director.view.phase === "done");
    assert.doesNotMatch(JSON.stringify([director.papers, director.view.plan.job.ask]), /Saturday/);
    assert.match(director.papers[FINAL].output.title, /Sunday/);

    const own = office();
    own.askFirst = false;
    void own.lead(toJob(lesson("vi").own.sample, "vi"), true);
    await until(own, () => own.view.phase === "done");
    void own.listen("đổi 20 thành 30 người");
    await until(own, () => own.view.phase !== "done");
    await until(own, () => own.view.phase === "done");
    assert.doesNotMatch(JSON.stringify([own.papers, own.view.plan.job]), /(?<!\d)20 (?:người|tên)|người người/);
    assert.match(own.view.plan.job.ask, /30 người/);
  },
  async "every job to try is one the free version has material for"() {
    const { workspace } = await load("/src/content/workspace.ts");
    for (const look of looks) {
      assert.ok(look.jobs.length && look.jobs.every((ask) => SAMPLES.some((sample) => sample.ask === ask)), look.id);
      const kinds = workspace(look).ideas.map((ask) => kindOfAsk(ask));
      assert.deepEqual(kinds, workspace(look).ideaKinds, look.id);
      assert.ok(kinds.length && kinds.every(Boolean), `${look.id}: ${kinds}`);
      assert.equal(new Set(kinds).size, kinds.length, "each shows something else");
    }
  },
  async "every page has an address, and links from the time of the one long page still arrive"() {
    const { PAGES, addressOf, pageOfPart, placeAt: pageAt } = await load("/src/content/pages.ts");
    for (const base of ["/", "/floor-six/"]) {
      for (const page of PAGES) {
        const address = addressOf(page, base);
        for (const typed of [address, address.replace(/.\/$/, (end) => end[0]), `${address}index.html`]) assert.equal(pageAt(typed, base), page, typed);
      }
      assert.equal(pageAt(`${base}nowhere/`, base), null);
    }
    assert.equal(pageAt("/learn/", "/floor-six/"), null, "not under our folder");
    for (const [part, page] of Object.entries({ floor: "work", check: "learn", enough: "learn", plan: "plan", staff: "team", api: "connect", questions: "help" })) assert.equal(pageOfPart(`#${part}`), page);
    for (const other of ["", "#plan=abcz", "#papers", "#constructor"]) assert.equal(pageOfPart(other), null, other);
    for (const look of looks) assert.deepEqual(look.ui.links.map(([id]) => id), [...PAGES], look.id);
  },
  async "every ready-made job has a page in both languages, and its example is that job"() {
    const { JOB_PLACES, jobAddress, otherTongue } = await load("/src/content/job-addresses.ts");
    const { aboutJob } = await load("/src/content/job-pages.ts");
    const { placeAt } = await load("/src/content/pages.ts");
    const { examples } = await load("/src/content/examples.ts");
    const { workspace } = await load("/src/content/workspace.ts");
    assert.equal(JOB_PLACES.length, 2 * (LIBRARY.length + 1));
    for (const base of ["/", "/floor-six/"]) for (const place of JOB_PLACES) {
      const address = jobAddress(place, base);
      assert.match(address.slice(base.length), /^(viec|jobs)\/([a-z0-9-]+\/)?$/);
      assert.equal(placeAt(address, base), place, address);
      assert.equal(placeAt(address.slice(0, -1), base), place, address);
      assert.equal(otherTongue(otherTongue(place)), place);
    }
    assert.equal(placeAt("/viec/khong-co/", "/"), null);
    for (const lang of ["vi", "en"]) {
      const all = examples(lang).flat();
      assert.deepEqual(all.map(([kind]) => kind).sort(), [...LIBRARY].sort());
      for (const [kind, ask] of all) assert.equal(kindOfAsk(ask), kind, ask);
      assert.equal(new Set(JOB_PLACES.filter((place) => place.lang === lang).map((place) => aboutJob(place).title)).size, LIBRARY.length + 1);
    }
    // The number is written out in a few places.
    for (const look of looks) assert.ok(workspace(look).allJobs.includes(String(LIBRARY.length)), look.id);
    for (const place of JOB_PLACES.filter(({ kind }) => !kind)) assert.ok(aboutJob(place).title.startsWith(String(LIBRARY.length)));
  },
  async "the page of a job opens in its own language, whatever was picked before"() {
    const { firstLook } = await load("/src/content/looks.ts");
    const at = (pathname, search = "") => { globalThis.location = { pathname, search }; const { id, lang } = firstLook(); return `${id} ${lang}`; };
    try {
      assert.equal(at("/viec/len-thuc-don/"), "office vi");
      assert.equal(at("/jobs/weekly-menu/"), "office en");
      assert.equal(at("/viec/", "?look=farm"), "farm vi");
      assert.equal(at("/jobs/", "?look=farm"), "office en");
    } finally { delete globalThis.location; }
  },
  async "every page is built with its own title, address and picture"() {
    const { SITE, dress, everyFile, sitemap } = await load("/build/pages.ts");
    const { painter } = await load("/build/previews.ts");
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    const files = everyFile();
    const built = files.map((file) => dress(html, file));
    for (const what of [/<title>([^<]*)/, /rel="canonical" href="([^"]*)/, /og:image" content="([^"]*)/, /name="description" content="([^"]*)/]) assert.equal(new Set(built.map((page) => page.match(what)[1])).size, files.length, String(what));
    files.forEach(({ address, lang }, i) => { assert.ok(built[i].includes(`<html lang="${lang}"`)); assert.ok(sitemap(files).includes(`<loc>${SITE}${address}</loc>`)); });
    assert.throws(() => dress("<html></html>", files[1]), /index.html/);
    assert.ok(dress(html, { ...files[1], about: 'a "b" <c> & $1' }).includes('content="a &quot;b&quot; &lt;c> &amp; $1"'));
    const paint = await painter(fileURLToPath(new URL("..", import.meta.url)));
    // Words that do not fit throw.
    for (const file of files.filter(({ image }) => image)) {
      const png = Buffer.from(paint(file));
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], file.address);
    }
  },
  async "“this is hard to follow” sends only what was shown"() {
    const { UNCLEAR_LENGTH, unclearLink, unclearNote } = await load("/src/content/unclear.ts");
    const it = { lang: "vi", title: "Học thử", path: "/learn/", look: "Phú Ông", size: "360 x 740", text: "  Bấm gì & ở đâu? #1  " };
    const query = new URL(unclearLink(it)).searchParams;
    assert.deepEqual(Object.fromEntries(query), unclearNote(it));
    assert.equal(query.get("body"), "Bấm gì & ở đâu? #1\n\nTrang: /learn/\nGiao diện: Phú Ông\nCỡ cửa sổ: 360 x 740");
    // GitHub refuses addresses over about 8,000 characters. This letter takes the most room.
    assert.ok(unclearLink({ ...it, text: "ế".repeat(5000) }).length < 8000, String(UNCLEAR_LENGTH));
  },
  async "nothing fetches both halves of a question"() {
    // The build turns `a ? import("x") : import("y")` into one fetch that brings x and y.
    const root = fileURLToPath(new URL("../src", import.meta.url));
    for (const path of (await readdir(root, { recursive: true })).filter((name) => /\.tsx?$/.test(name)))
      assert.doesNotMatch(await readFile(`${root}/${path}`, "utf8"), /\?\s*import\([^()]*\)\s*:\s*import\(/, `${path}: put each import in a function of its own`);
  },
  async "every box on the page has a name of its own, after its file"() {
    const root = fileURLToPath(new URL("../src/components", import.meta.url));
    const seen = new Map();
    for (const path of (await readdir(root, { recursive: true })).filter((name) => name.endsWith(".tsx"))) {
      const file = path.split(/[\\/]/).at(-1).replace(".tsx", "");
      const kebab = file.replace(/(?<!^)([A-Z])/g, "-$1").toLowerCase();
      const code = await readFile(`${root}/${path}`, "utf8");
      for (const tag of code.matchAll(/<(?:div|section|header|footer|main|nav|aside|dialog|form)(?=[\s>])/g)) {
        const [, name] = code.slice(tag.index).match(/className=(?:"|\{cn\(\s*")([^\s"]+)/) ?? [];
        assert.match(name ?? "", new RegExp(`^${kebab}(-[a-z]+)*$`), `${path}: ${code.slice(tag.index, tag.index + 80)}`);
        assert.ok(!seen.has(name), `${name} is in ${path} and in ${seen.get(name)}`);
        seen.set(name, path);
      }
    }
    assert.ok(seen.size > 100);
  },
};

Object.assign(tests, (await import("./office.mjs")).default({ load, office, until, play, sumsOf, scriptedJob, SAID, UNRELATED, looks }));

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try { await test(); console.log(`ok   ${name}`); } catch (error) { failed++; console.error(`FAIL ${name}\n`, error); }
}
await vite.close();
process.exit(failed ? 1 : 0);
