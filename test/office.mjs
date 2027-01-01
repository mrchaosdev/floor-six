import assert from "node:assert/strict";

/** Requests the free version has nothing for: what the job next to it is about, and what to be careful with. */
const STRANGE = [
  ["Viết bài thơ tặng mẹ", null], ["Nấu phở bò cho 4 người", "party"], ["Cầu hôn bạn gái ở bãi biển", "party"], ["Đặt tên cho con gái", null],
  ["Chữa đau dạ dày", null, /bác sĩ/], ["Giảm 5 kg trong 2 tháng", null, /bác sĩ/], ["Kiện công ty nợ lương", null, /luật sư/], ["Đầu tư chứng khoán 50 triệu", "budget", /mất được/],
  ["Trồng rau trên sân thượng", null], ["Xin nghỉ việc sao cho êm", "cv"], ["Quay video giới thiệu sản phẩm", "social"], ["Dịch hợp đồng sang tiếng Anh", null, /luật sư/],
  ["Lập trình game rắn săn mồi", "website"], ["Nuôi mèo con mới đẻ", null], ["Sửa vòi nước bị rò", null], ["Viết tiểu thuyết trinh thám", "report"],
  ["Write a poem for my wife", null], ["Recipe for banana bread", "party"], ["Fix my login page", "website"], ["Translate this letter into French", null],
  ["Name my startup", "shop"], ["My back hurts every morning", null, /doctor/], ["Sue my landlord", null, /lawyer/], ["Invest $5,000", "budget", /afford to lose/],
  ["Grow tomatoes on a balcony", null], ["Write a novel about the sea", "report"], ["Train my dog to sit", null], ["Hire a nanny", null], ["asdf qwer zxcv", null], ["Build a mobile game", "website"],
];
const DAY = /^(?:thứ|chủ|mon|tues)/i;

export default ({ load, office, until, play, sumsOf, scriptedJob, looks }) => ({
  async "thirty strange requests get a plain no, the job next to it and a text to take along"() {
    const { askBack } = await load("/src/team/library/ask.ts");
    const { kindOfAsk } = await load("/src/team/library/match.ts");
    assert.equal(STRANGE.length, 30);
    for (const [ask, near, care] of STRANGE) {
      const vi = /[à-ỹđ]/i.test(ask);
      const back = askBack(ask, vi ? "vi" : "en");
      assert.equal(back?.kind, "none", ask);
      assert.equal(back.lang, vi ? "vi" : "en", ask);
      assert.equal(back.close, near !== null, ask);
      const kinds = back.near.map(kindOfAsk);
      assert.ok(kinds.length && kinds.every(Boolean), `${ask}: ${back.near}`);
      if (near) assert.deepEqual(kinds, [near], ask);
      for (const other of back.near) assert.equal(askBack(other, back.lang), null, `${other} runs at once`);
      if (care) assert.match(back.care, care, ask); else assert.equal(back.care, "", ask);
      assert.ok(back.prompt.includes(ask) && back.prompt.length > 400, ask);
      const director = office();
      await director.listen(ask);
      assert.deepEqual([director.view.phase, director.view.plan, director.view.back?.kind], ["idle", null, "none"], `${ask}: nobody acts as if`);
    }
  },
  async "a page without a server is asked nothing, and gets no key"() {
    const { connection, liveReady, listModels } = await load("/src/team/live.ts");
    const [real, was] = [globalThis.fetch, globalThis.location];
    let asked = 0;
    globalThis.fetch = async () => { asked++; throw new Error("nobody there"); };
    try {
      connection.keys = { claude: "typed-by-somebody" };
      globalThis.location = { hostname: "mrchaosdev.github.io" };
      assert.deepEqual([await liveReady("vi"), await listModels({ url: "http://x", model: "y" }, "typed"), asked], [null, [], 0]);
      globalThis.location = { hostname: "localhost" };
      assert.deepEqual([await liveReady("vi"), asked], [null, 1]);
    } finally { globalThis.fetch = real; globalThis.location = was; connection.keys = {}; }
  },
  async "a result becomes a Word and an Excel file that open, count and stay safe"() {
    const [{ toDocx }, { toXlsx, numberIn }, { fileName }, { unzipSync, strFromU8 }] = [await load("/src/team/export/docx.ts"), await load("/src/team/export/xlsx.ts"), await load("/src/team/export/save.ts"), await import("fflate")];
    for (const [cell, lang, value, sign] of [["250.000 đ", "vi", 250000, "đ"], ["1,5 triệu", "vi", 1.5e6, "đ"], ["2 tỷ", "vi", 2e9, "đ"], ["55%", "vi", 0.55, "%"], ["0,75", "vi", 0.75, ""], ["$1,040", "en", 1040, "$"], ["$12.50", "en", 12.5, "$"], ["1,050", "en", 1050, ""]]) assert.deepEqual(numberIn(cell, lang), { value, sign }, cell);
    for (const cell of ["0901234567", "+84 901", "3,5 kg", "…", "", "=1+1", "20/12", "1-2", "12.34.56"]) assert.equal(numberIn(cell, "vi"), null, cell);
    /** Every tag that opens closes again, in the right order. */
    const whole = (text, from) => {
      const open = [];
      for (const [, end, name, own] of text.replace(/^<\?.*?\?>/, "").matchAll(/<(\/)?([\w:]+)(?:\s[^<>]*?)?(\/)?>/g)) if (end) assert.equal(open.pop(), name, from); else if (!own) open.push(name);
      assert.deepEqual(open, [], from);
      assert.doesNotMatch(text, /&(?!amp;|lt;|gt;|quot;|#\d+;)|undefined|NaN|[\u0000-\u0008]/, from);
    };
    const done = async (ask, lang) => { const job = await scriptedJob(ask, lang); return { ask, lang, real: false, at: 1, final: job.final, parts: job.tasks.map(({ file, output }) => ({ file, output })), prompt: "", steps: [] }; };
    for (const [ask, lang] of [["Tổ chức sinh nhật cho 20 người, 5 triệu", "vi"], ["Buy a laptop under $700", "en"], ["So sánh 3 báo giá", "vi"], ["Rent an apartment for 2, $1,200 a month", "en"]]) {
      const job = await done(ask, lang);
      const evil = '=HYPERLINK("http://x") <b>&\u0007\ud800';
      const first = job.parts.find(({ output }) => output.type === "table");
      first.output = { ...first.output, rows: [[evil, "+84 901", "0901234567", "@x"].slice(0, first.output.columns.length), ...first.output.rows] };
      const [word, excel] = [toDocx(job), toXlsx(job)].map((file) => Object.fromEntries(Object.entries(unzipSync(file)).map(([name, data]) => [name, strFromU8(data)])));
      for (const files of [word, excel]) for (const [name, text] of Object.entries(files)) whole(text, `${ask} ${name}`);
      const doc = word["word/document.xml"];
      assert.ok(/mẫu|sample/i.test(doc) && doc.includes("&lt;b&gt;&amp;") && (doc.match(/<w:tbl>/g) ?? []).length === job.parts.filter(({ output }) => output.type === "table").length, ask);
      const sheets = Object.entries(excel).filter(([name]) => name.includes("sheets/")).map(([, text]) => text).join("");
      assert.doesNotMatch(sheets, /<f>[^<]*HYPERLINK/, "what somebody typed is never worked out");
      assert.ok(sheets.includes("=HYPERLINK(") && sheets.includes("0901234567</t>") === (first.output.columns.length > 2));
      const sums = [...sheets.matchAll(/<f>SUM\((\w)(\d+):\w(\d+)\)<\/f><v>([\d.]+)<\/v>/g)];
      assert.ok(sums.length, `${ask} has totals`);
      assert.match(fileName(job, "docx"), lang === "vi" ? /^[a-z0-9-]+-ban-mau\.docx$/ : /^[a-z0-9-]+-sample\.docx$/);
    }
  },
  async "files of your own are read on this computer, and a bad one is refused in words"() {
    const [{ readFile, FILE }, { toDocx }, { toXlsx }, { zipSync, strToU8 }] = [await load("/src/team/files/read.ts"), await load("/src/team/export/docx.ts"), await load("/src/team/export/xlsx.ts"), await import("fflate")];
    const file = (name, data, type = "") => new File([data], name, { type });
    const why = async (one) => { try { await readFile(one); return "read"; } catch (error) { return error.why ?? String(error); } };
    const table = { type: "table", title: "Giá", columns: ["Món", "Giá"], rows: [["Phở & bún <1>", "45.000 đ"], ["Chè", "20.000 đ"]], note: "" };
    const job = { ask: "Thực đơn", lang: "vi", real: false, at: 1, final: { type: "final", title: "Quán", summary: "Một\n\nHai", review: [] }, parts: [{ file: "gia.csv", output: table }], prompt: "", steps: [] };
    const word = await readFile(file("a.docx", toDocx(job)));
    assert.match(word.text, /Phở & bún <1> \| 45\.000 đ/);
    const excel = await readFile(file("a.xlsx", toXlsx(job)));
    assert.match(excel.text, /^\[.+\]\n/); assert.match(excel.text, /Phở & bún <1> \| 45000/); assert.ok(excel.count >= 1);
    // Days are numbers in Excel, and an empty cell may be left out.
    const book = (sheet, styles = '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="170"/></cellXfs><numFmt numFmtId="170" formatCode="0 &quot;days&quot;"/>') => zipSync({ "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="S&amp;1" sheetId="1" r:id="r1"/></sheets></workbook>'), "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>'), "xl/styles.xml": strToU8(styles), "xl/worksheets/sheet1.xml": strToU8(sheet) });
    assert.equal((await readFile(file("d.xlsx", book('<sheetData><row r="1"><c r="A1" s="1"><v>46388</v></c><c r="C1" s="2"><v>3</v></c><c r="D1" t="b"><v>1</v></c></row><row r="2"/></sheetData>')))).text, "[S&1]\n2027-01-01 | | 3 | TRUE");
    const long = await readFile(file("l.csv", "ắ,".repeat(400_000)));
    assert.ok(long.cut && new TextEncoder().encode(JSON.stringify(long.text)).length <= FILE.sent);
    assert.equal((await readFile(file("u.txt", new Uint8Array([0xff, 0xfe, 0x41, 0, 0xea, 0x1e])))).text, "Aẫ".replace("ẫ", "\u1eea"));
    const docx = toDocx(job);
    for (const [wanted, one] of [["empty", file("e.txt", "")], ["empty", file("e.csv", " \n ")], ["broken", file("b.docx", docx.slice(0, docx.length / 2))], ["broken", file("b.xlsx", docx)], ["kind", file("z.zip", docx)], ["kind", file("p.exe", new Uint8Array([77, 90, 0, 3, 0, 0]))],
      ["old", file("o.doc", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]))], ["locked", file("o.docx", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]))], ["picture", file("p.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "image/png")], ["big", file("big.txt", new Uint8Array(FILE.bytes + 1))], ["empty", file("n.xlsx", book("<sheetData/>"))]]) assert.equal(await why(one), wanted, one.name);
    // A few kilobytes that would become fifty megabytes.
    assert.equal(await why(file("bomb.docx", zipSync({ "word/document.xml": new Uint8Array(50_000_000) }))), "big");
    const hostile = ["<w:p ".repeat(200_000), `<c ${"s".repeat(200_000)}`, "<row>".repeat(100_000), "<si>".repeat(100_000)];
    for (const text of hostile) { const from = Date.now(); await why(file("h.xlsx", book(text))); await why(file("h.docx", zipSync({ "word/document.xml": strToU8(text) }))); assert.ok(Date.now() - from < 3000, text.slice(0, 5)); }
  },
  async "a run can be seen again, every paper as it was at that moment"() {
    const [{ paperAt, jump, lengthOf, newFilm }, { FINAL }] = [await load("/src/team/film.ts"), await load("/src/team/director/index.ts")];
    const director = await play("Open a bakery this Saturday");
    const { film, view: { bars, lines, plan } } = director;
    const all = lengthOf(film, bars, lines), [back] = film.backs;
    assert.ok(back && all >= back.at && all < 600, "the sample has one that is sent back");
    const [then, later] = [paperAt(film, back.id, back.at), paperAt(film, back.id, all)];
    assert.deepEqual([then.version, then.problem, later.version, later.problem, later.status], [1, back.problem, 2, "", "done"]);
    assert.notDeepEqual(then.output, later.output);
    assert.deepEqual(later.output, director.papers[back.id].output);
    assert.deepEqual([paperAt(film, FINAL, back.at).output, paperAt(film, back.id, -1).status], [null, "todo"]);
    assert.deepEqual([jump(film, -1, 1), jump(film, back.at, 1) === back.at, jump(film, all, -1), jump(film, 0, -1)], [back.at, false, film.backs.at(-1).at, null]);
    assert.ok(plan.job.tasks.every(({ id }) => paperAt(film, id, all).status === "done") && lines.every(({ at }, i) => !i || at >= lines[i - 1].at));
    assert.equal(lengthOf(newFilm(), [], []), 1);
  },
  async "a part says what it rests on, and what rests on nothing is not verified"() {
    const { sourcesOf } = await load("/src/team/jobs.ts");
    const tasks = [{ id: "a", needs: ["c"], sources: ["x.pdf"] }, { id: "b", needs: ["a", "d"], sources: [] }, { id: "c", needs: ["a"] }, { id: "d", needs: [], sources: ["y", "x.pdf"] }, { id: "e", needs: [] }];
    assert.deepEqual(["a", "b", "c", "e", "?"].map((id) => sourcesOf({ tasks }, id)), [["x.pdf"], ["x.pdf", "y"], ["x.pdf"], [], []]);
  },
  async "a table that is empty, huge or oddly named still gives files that open"() {
    const [{ toDocx }, { toXlsx }, { unzipSync, strFromU8 }] = [await load("/src/team/export/docx.ts"), await load("/src/team/export/xlsx.ts"), await import("fflate")];
    const table = (columns, rows, title = "") => ({ type: "table", title, columns, rows, note: "" });
    const parts = [["none.csv", table([], [])], ["History.csv", table(["a"], [["x".repeat(40_000)]], "t".repeat(9000))], ["'quoted'.csv", table(["a"], [["_x0041_"]])], ["\u{1f600}".repeat(20) + ".csv", table(["a", "b"], [["1", "2"], ["Tổng quan", "7"], ["Tổng tiền, hỏi gì thêm?", "…"]])]].map(([file, output]) => ({ file, output }));
    const job = { ask: "x", lang: "vi", real: false, at: 1, final: { type: "final", title: "", summary: "", review: [] }, parts, prompt: "", steps: [] };
    const read = (file) => Object.fromEntries(Object.entries(unzipSync(file)).map(([name, data]) => [name, strFromU8(data)]));
    const [word, excel] = [read(toDocx(job)), read(toXlsx(job))];
    assert.ok(!word["word/document.xml"].includes("<w:tblGrid></w:tblGrid>"));
    const names = [...excel["xl/workbook.xml"].matchAll(/<sheet name="([^"]*)"/g)].map(([, name]) => name);
    assert.equal(names.length, 4, "a table without columns has no sheet");
    for (const name of names) assert.ok(name && name.length <= 31 && !/^'|'$|^history$|[[\]:*?/\\]/i.test(name) && name.isWellFormed(), name);
    const sheets = Object.entries(excel).filter(([name]) => name.includes("sheets/")).map(([, text]) => text).join("");
    for (const [, high] of sheets.matchAll(/ ht="([\d.]+)"/g)) assert.ok(high > 0 && high <= 409, high);
    for (const [, text] of sheets.matchAll(/<t xml:space="preserve">([^<]*)/g)) assert.ok(text.length <= 32_767);
    assert.ok(sheets.includes("_x005F_x0041_") && !sheets.includes("<f>"), "only a real total is a sum");
  },
  async "numbers and days that were typed are the ones that are used"() {
    const { shareMoney } = await load("/src/team/library/kit.ts");
    assert.deepEqual(shareMoney(45e6, [85, 15]), [38.25e6, 6.75e6]);
    for (const [ask, lang, says, not] of [
      ["Lên thực đơn 3 ngày cho 2 người", "vi", /3 bữa tối cho 2 người/, /7 bữa tối/], ["Meal plan for 5 days for 2 people", "en", /5 dinners for 2/, /7 dinners/],
      ["Thực đơn gia đình 4 người, 6 triệu mỗi tháng", "vi", /Chợ trong 1,4 triệu/, /Chợ trong 6 triệu/],
      ["Trả nợ 60 triệu, mỗi tháng trả được 5 triệu", "vi", /Nợ 60 triệu, mỗi tháng trả 5 triệu thì khoảng 12 tháng/], ["So sánh hai báo giá", "vi", /So 2 nơi/], ["Compare 5 quotes for a new roof under $9,000", "en", /5 offers to compare/],
      ["Họp phụ huynh trong 2 tiếng rưỡi cho 25 người", "vi", /Buổi họp 150 phút, trong đó 50 phút/], ["Parents' evening for 28 parents on 12 January at 6 pm, 45 minutes", "en", /A meeting of 45 minutes, with 15 for questions/],
      ["Tuyển nhân viên bán hàng 25k một giờ", "vi", /25\.000 đ một giờ/], ["Hire a cook for $2,400 a month", "en", /\$2,400 a month/], ["Repaint my living room in 1 day, $300", "en", /About 1 day of work/],
      ["Kinh doanh quán ăn 300 triệu", "vi", /"quán ăn"/], ["Mở tiệm bánh ngày 1/3, vốn 50 triệu", "vi", /"tiệm bánh"/], ["Ôn thi đại học 30 ngày, 3 giờ mỗi ngày", "vi", /Bạn có 60 giờ/],
      ["Chia lương 12 triệu cho cả tháng", "vi", /không phải tư vấn tài chính/], ["Move to a new flat", "en", /not legal advice/], ["10 posts for my bakery in 2 weeks", "en", /10 posts in 2 weeks/],
      ["Chia lương 14 triệu, muốn để dành 3 triệu mỗi tháng", "vi", /Trong 14 triệu, để dành 3 triệu/, /2,8 triệu ngay/], ["Để dành 3 triệu mỗi tháng, lương 14 triệu", "vi", /Trong 14 triệu, để dành 3 triệu/], ["Budget my salary of $3,200, save $500 a month", "en", /Out of \$3,200, put \$500 aside/, /\$640 aside/],
      ["Tiết kiệm 20 triệu trong 10 tháng", "vi", /2 triệu mỗi tháng thì sau 12 tháng được 24 triệu/], ["Lương 10 triệu, muốn để dành 12 triệu mỗi tháng", "vi", /nhiều hơn số tiền đang có/], ["Lương 15 triệu, tiết kiệm 10%", "vi", /Trong 15 triệu, để dành 1,5 triệu/], ["How to save money with a salary of $2,000", "en", /Out of \$2,000, put \$400 aside/],
      ["Tổ chức thôi nôi cho bé gái, 35 khách, 9 triệu", "vi", /Tiệc thôi nôi/, /35 là số bé/], ["Tiệc sinh nhật cho 12 bé", "vi", /12 là số bé/], ["Mở tiệm trà sữa gần trường học, vốn 120 triệu", "vi", /"tiệm trà sữa"/], ["Phỏng vấn làm lễ tân khách sạn tuần sau", "vi", /Ứng tuyển lễ tân khách sạn –/],
      ["Study for my final exam in 10 days, 3 hours a day", "en", /You have 21 hours/, /1 week/], ["Làm website bán bánh kem ở Cần Thơ", "vi", /"Bánh kem"/], ["A community clean-up event for 50 people, $400", "en", /50 guests/],
      ["Dọn nhà trong 5 ngày", "vi", /Hôm nay, còn 5 ngày.*Trước 3 ngày.*Trước 2 ngày/, /tuần trước|Trước \d tuần/], ["Move house in 10 days", "en", /Today, 10 days to go.*5 days before/, /weeks before/], ["Chuyển nhà trong tháng sau", "vi", /Trước 4 tuần/],
      ["Exam in 5 days, 2 hours a day", "en", /You have 10 hours/], ["Ôn thi bằng lái xe máy trong 10 ngày", "vi", /Bạn có 7 giờ để học lái xe/, /môn này/],
      ["I earn 2500 dollars, saving 400 a month", "en", /Out of \$2,500, put \$400 aside/], ["I earn 2500 and save 400 a month", "en", /Out of 2,500, put 400 aside/], ["Salary 40k a year, save 500 dollars a month", "en", /\$40,000 a year is about \$3,333 a month/], ["Save up for a car, $5,000 in 10 months", "en", /Put \$500 aside/, /Out of/], ["Lương 9 triệu 5, tiền trọ 2 triệu", "vi", /Trong 9,5 triệu/], ["Lương 18 triệu, thuê nhà 4 triệu, muốn để dành 3 triệu", "vi", /Trong 18 triệu, để dành 3 triệu/],
      ["Tiệc sinh nhật cho 12 bé và 8 người lớn", "vi", /20 khách thì cần 20 phần/, /là số bé/], ["Mua tivi 8 triệu 5 người xem", "vi", /8 triệu là mức cao nhất/], ["Sell my old sofa and bike", "en", /\["sofa","…".*\["bike","…"/], ["Weekend trip to Lisbon for 2", "en", /A weekend is counted as 2 days/, /No length given/],
    ]) {
      const written = JSON.stringify(await scriptedJob(ask, lang));
      assert.match(written, says, ask);
      if (not) assert.doesNotMatch(written, not, ask);
    }
  },
  async "what is ticked off is kept for its own job, and rubbish does no harm"() {
    const { readTicks, withTick, isTodo } = await load("/src/components/Todo/ticks.ts");
    let ticks = withTick(withTick({}, 5, "a"), 5, "b");
    assert.deepEqual(readTicks(JSON.stringify(ticks)), { 5: ["a", "b"] });
    assert.deepEqual(withTick(ticks, 5, "a"), { 5: ["b"] });
    assert.deepEqual(withTick({ 5: ["a"] }, 5, "a"), {});
    for (let job = 1; job <= 60; job++) ticks = withTick(ticks, job, "x");
    assert.equal(Object.keys(ticks).length, 50);
    assert.ok(ticks[60] && !ticks[1]);
    for (const text of [null, "", "[]", "null", "{", '{"5":"a"}', '{"__proto__":["a"]}', '{"5":[1]}']) assert.deepEqual(readTicks(text), {}, String(text));
    assert.deepEqual([["Khi nào", "Làm gì"], ["To buy", "Each"], ["Step", "Done when"], ["Step", "Days"], ["Tuần", "Mức chi"]].map(isTodo), [true, true, true, false, false]);
  },
  async "a job of every kind is two presses away, and starts at once"() {
    const [{ examples }, { kindOfAsk, LIBRARY }, { askBack }, { workspace }] = await Promise.all(["/src/content/examples.ts", "/src/team/library/match.ts", "/src/team/library/ask.ts", "/src/content/workspace.ts"].map(load));
    for (const look of looks) {
      const all = examples(look.lang);
      assert.equal(all.length, workspace(look).groups.length);
      assert.deepEqual(all.flat().map(([kind]) => kind).sort(), [...LIBRARY].sort());
      for (const [kind, ask] of all.flat()) { assert.equal(kindOfAsk(ask), kind, ask); assert.equal(askBack(ask, look.lang), null, ask); }
    }
  },
  async "whoever you are, there are jobs in your own words that start at once"() {
    const [{ ROLES, roles }, { kindOfAsk }, { askBack }, { workspace }] = await Promise.all(["/src/content/roles.ts", "/src/team/library/match.ts", "/src/team/library/ask.ts", "/src/content/workspace.ts"].map(load));
    for (const look of looks) {
      assert.equal(workspace(look).roles.length, ROLES.length);
      for (const id of ROLES) {
        const { line, jobs } = roles(look.lang)[id];
        assert.ok(line && jobs.length >= 4, id);
        for (const [kind, ask] of jobs) { assert.equal(kindOfAsk(ask), kind, ask); assert.equal(askBack(ask, look.lang), null, ask); }
      }
    }
  },
  async "the link of a class holds the lessons and the job, and nothing about anybody"() {
    const [{ toClassLink, fromClassHash }, { pack }, { CLASS_LESSONS, CLASS_ASK }, { pageOfPart }] = await Promise.all(["/src/team/shareClass.ts", "/src/team/share.ts", "/src/content/class.ts", "/src/content/pages.ts"].map(load));
    const at = { hostname: "a.example", origin: "https://a.example", pathname: "/" };
    const hashOf = (plan) => new URL(toClassLink(plan, at)).hash;
    const plan = { lang: "vi", lessons: ["split", "check"], ask: "Dã ngoại cho lớp 40 học sinh" };
    assert.deepEqual(fromClassHash(hashOf(plan)), plan);
    assert.deepEqual(fromClassHash(hashOf({ lang: "en", lessons: [...CLASS_LESSONS], ask: "" })), { lang: "en", lessons: [...CLASS_LESSONS], ask: "" });
    assert.equal(pageOfPart(hashOf(plan)), "learn");
    assert.equal(fromClassHash("#plan=abc"), null);
    assert.equal(fromClassHash(hashOf(plan).slice(0, -4)), "broken");
    for (const bad of [null, {}, [2, "vi", [0], ""], [1, "fr", [0], ""], [1, "vi", [99], ""], [1, "vi", ["brief"], ""], [1, "vi", [], "  "], [1, "vi", [0], 5]]) assert.equal(fromClassHash(`#class=${pack(bad)}`), "broken", JSON.stringify(bad));
    assert.equal(fromClassHash(`#class=${pack([1, "vi", [0, 0], "x".repeat(999)])}`).ask.length, CLASS_ASK);
  },
  async "the show asks first, answers one line at a time, and ends every lesson with what to remember"() {
    const [{ stepsOf }, { course }] = await Promise.all(["/src/components/Stage/steps.ts", "/src/content/course.ts"].map(load));
    for (const lang of ["vi", "en"]) {
      const { drills } = course(lang);
      const steps = stepsOf(drills);
      assert.deepEqual(steps[0], { lesson: 0, shown: 0 });
      drills.forEach(({ lines }, i) => assert.deepEqual(steps.filter(({ lesson }) => lesson === i).map(({ shown }) => shown), [...Array(lines.length + 2).keys()]));
    }
  },
  async "what is said about health, money and law keeps to its limits"() {
    for (const [ask, lang, says] of [["Đi khám sức khỏe định kỳ", "vi", /không nói bạn cần khám mục nào/], ["A yearly check-up", "en", /does not say which tests you need/], ["Trả hết nợ 50 triệu trong 12 tháng", "vi", /chưa tính lãi/], ["Pay off my $5,000 debt in 12 months", "en", /before interest/], ["Thuê nhà cho 3 người, 6 triệu mỗi tháng", "vi", /không phải tư vấn pháp lý/], ["Rent an apartment for 2, $1,200 a month", "en", /not legal advice/], ["Tuyển nhân viên bán hàng", "vi", /cơ quan lao động/], ["Hire a shop assistant", "en", /labour office/]]) {
      const written = JSON.stringify(await scriptedJob(ask, lang));
      assert.match(written, says, ask);
      assert.doesNotMatch(written, /\d ?(?:mg|ml|viên|tablets?|pills?)\b|(?:chắc chắn|cam kết|guaranteed?) (?:lãi|lời|profit|return)|(?:theo|điều) (?:luật|\d+)|by law/i, ask);
    }
    const { rows } = (await scriptedJob("Trả hết nợ 50 triệu trong 10 tháng", "vi")).tasks.find(({ id }) => id === "pace").output;
    assert.deepEqual(rows.map((row) => row.slice(0, 2)), [["5 tháng", "10 triệu"], ["10 tháng", "5 triệu"], ["20 tháng", "2,5 triệu"]]);
  },
  async "the lessons are the same in both languages, and each has something to find"() {
    const { course } = await load("/src/content/course.ts");
    const shape = (lang) => course(lang).drills.map(({ id, lines, start }) => [id, Boolean(start), lines.map(([, fits]) => fits)]);
    assert.deepEqual(shape("vi"), shape("en"));
    for (const lang of ["vi", "en"]) for (const { lines, end, task } of course(lang).drills) {
      assert.ok(lines.length === 6 && lines.filter(([, fits]) => fits).length >= 3 && lines.some(([, fits]) => !fits));
      assert.equal(new Set(lines.map(([text]) => text)).size, 6);
      // Under three minutes, also for a slow reader.
      assert.ok([task, end, ...lines.flat()].join(" ").split(/\s+/).length < 200);
    }
  },
  async "every mishap has one way out, the same in both languages, and the other ways cost more"() {
    const { mishap } = await load("/src/content/mishap.ts");
    const { named } = await load("/src/team/staff.ts");
    const shape = (lang) => mishap(lang).cases.map(({ id, look, best, ways, paper }) => [id, look, best, ways.map(({ after }) => after), paper[1].length]);
    assert.deepEqual(shape("vi"), shape("en"));
    for (const lang of ["vi", "en"]) for (const { ways, best, paper, look, ...rest } of named(mishap(lang)).cases) {
      assert.equal(ways.length, 3);
      assert.ok(paper[1][look]);
      for (const [i, { after }] of ways.entries()) assert.equal(after.slips, i === best ? 0 : 1, rest.id);
      assert.doesNotMatch(JSON.stringify([ways, rest]), /\{\w+\}/, "a name is missing");
    }
  },
  async "what was learned is kept as names of lessons only, and can be forgotten"() {
    const { readLearned } = await load("/src/team/progress.ts");
    const { CLASS_LESSONS } = await load("/src/content/class.ts");
    const { learnedWords } = await load("/src/content/learned.ts");
    assert.deepEqual(readLearned(["check", "brief", "brief", "x", 5, null]), ["brief", "check"]);
    for (const bad of [null, {}, "brief", 5]) assert.deepEqual(readLearned(bad), []);
    for (const lang of ["vi", "en"]) for (const id of CLASS_LESSONS) assert.ok(learnedWords(lang).rules[id], id);
  },
  async "a file with everything goes to another browser, and a bad one changes nothing"() {
    const { toBackup, takeBackup, keptNow } = await load("/src/team/backup.ts");
    const shelf = (start = {}, most = Infinity) => {
      const kept = new Map(Object.entries(start));
      return { kept, getItem: (key) => kept.get(key) ?? null, removeItem: (key) => void kept.delete(key), setItem(key, value) {
        const size = [...kept].reduce((sum, [name, text]) => sum + (name === key ? 0 : text.length), 0) + value.length;
        if (size > most) throw new Error("full");
        kept.set(key, value);
      } };
    };
    const job = (at, ask = `job ${at}`) => ({ ask, lang: "vi", real: false, at, final: { type: "final", title: "T", summary: "S", review: [] }, parts: [{ file: "a.md", output: { type: "text", title: "t", body: "b" } }], prompt: "p", steps: [] });
    const plan = { ask: "x", parts: [{ id: "a", title: "A", goal: "g", kind: "make", type: "text", needs: [] }] };
    const old = shelf({ "floor-six:done": JSON.stringify([job(3), job(1)]), "floor-six:plans": JSON.stringify([{ name: "P", plan }]), "floor-six:learned": '["brief"]', "floor-six:ticks": '{"3":["x"]}', "floor-six:look": "{}", "floor-six:own": JSON.stringify([{ id: "own1", name: "Mít", kind: "make", body: "Dịch", never: "Đổi tên", row: 3 }, { id: "own1", name: "Hai" }]), "other": "secret" });
    const file = toBackup(old);
    assert.ok(!file.includes("secret"));
    const fresh = shelf();
    assert.deepEqual(takeBackup(file, fresh), { jobs: 2, teams: 0, people: 1, plans: 1, learned: 1, left: 0 });
    assert.deepEqual(JSON.parse(fresh.getItem("floor-six:done")), [job(3), job(1)]);
    assert.deepEqual(takeBackup(file, fresh), { jobs: 0, teams: 0, people: 0, plans: 0, learned: 0, left: 0 }, "twice adds nothing");
    // What is here stays, and the new one goes to its place in time.
    const mine = shelf({ "floor-six:done": JSON.stringify([job(3, "mine"), job(2)]) });
    takeBackup(file, mine);
    assert.deepEqual(JSON.parse(mine.getItem("floor-six:done")).map(({ ask }) => ask), ["mine", "job 2", "job 1"]);
    const many = shelf({ "floor-six:done": JSON.stringify(Array.from({ length: 50 }, (_, i) => job(100 + i))) });
    assert.equal(takeBackup(file, many).left, 2, "none of yours is pushed out");
    assert.equal(keptNow(many).jobs, 50);
    for (const bad of ["", "{", "null", "[]", "{}", '{"kind":"floor-six-backup","version":1}', '{"kind":"floor-six-backup","version":1,"data":[]}', file.slice(0, -9)]) {
      const before = new Map(mine.kept);
      assert.equal(takeBackup(bad, mine), "broken", bad);
      assert.deepEqual(mine.kept, before);
    }
    assert.equal(takeBackup(file.replace('"version":1', '"version":2'), mine), "newer");
    // A job that would break the page when it is opened stays out.
    const rotten = JSON.parse(file); rotten.data.jobs = [{ ...job(9), final: { type: "table" } }, null, job(8)];
    assert.deepEqual(takeBackup(JSON.stringify(rotten), shelf()).jobs, 1);
    // No room: all of it goes back.
    const start = { "floor-six:done": JSON.stringify([job(7)]), "floor-six:teams": "[]" };
    const tight = shelf(start, start["floor-six:done"].length + 250);
    assert.equal(takeBackup(file, tight), "full");
    assert.deepEqual(Object.fromEntries(tight.kept), start);
  },
  async "the calendar file has the right days, and the clock of Vietnam"() {
    const { datesOf, toIcs, minuteOf } = await load("/src/team/export/ics.ts");
    for (const [time, minute] of [["18h", 1080], ["18h30", 1110], ["7 giờ tối", 1140], ["7 giờ rưỡi tối", 1170], ["2 giờ chiều", 840], ["6:30 pm", 1110], ["8 am", 480], ["12 am", 0], ["12 giờ trưa", 720], ["12 giờ đêm", 0], ["1 giờ đêm", 60], ["10 giờ đêm", 1320], ["8 giờ sáng", 480]]) assert.equal(minuteOf(time), minute, time);
    const file = async (ask, lang, at = Date.UTC(2095, 0, 10)) => { const job = await scriptedJob(ask, lang); return { ask, lang, real: false, at, final: job.final, parts: job.tasks.map(({ file, output }) => ({ file, output })), prompt: "", steps: [] }; };
    const read = (job) => new TextDecoder().decode(toIcs(job));
    const party = await file("Tiệc sinh nhật cho 20 người ngày 20/3/2095 18h", "vi");
    const text = read(party);
    assert.ok(text.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75), "no line is too long");
    const lines = text.replaceAll("\r\n ", "").split("\r\n");
    assert.deepEqual([lines[0], lines.at(-2), lines.at(-1)], ["BEGIN:VCALENDAR", "END:VCALENDAR", ""]);
    // 18:00 in Vietnam is 11:00 in UTC, and three hours before that is 8:00.
    for (const line of ["DTSTART:20950320T110000Z", "DTSTART:20950320T080000Z", "DTSTART;VALUE=DATE:20950313", "DTEND;VALUE=DATE:20950314", "DTSTART;VALUE=DATE:20950319"]) assert.ok(lines.includes(line), line);
    assert.equal(lines.filter((line) => line === "BEGIN:VEVENT").length, datesOf(party).length);
    assert.equal(new Set(lines.filter((line) => line.startsWith("UID:"))).size, datesOf(party).length);
    assert.ok(lines.includes("SUMMARY:Chốt số khách\\, đặt bánh"), "commas do not end the text");
    assert.match(read(await file("Birthday party for 20 people on 5 May 2095 at 6:30 pm", "en")), /DTSTART:20950505T183000\r/);
    assert.match(read(await file("Đi Đà Lạt 3 ngày 20/3/2095, 2 người", "vi")), /DATE:20950320\r\nDTEND;VALUE=DATE:20950323/);
    assert.deepEqual(datesOf(await file("Tiệc sinh nhật cho 20 người", "vi")), [], "no date, no calendar");
    // Around New Year the days before are in the year before.
    assert.ok(datesOf(await file("Chuyển nhà ngày 5/1/2096", "vi")).some(({ day }) => day.getFullYear() === 2095));
  },
  async "two versions are held against each other line by line"() {
    const { compare, changesIn, marked } = await load("/src/team/compare.ts");
    assert.deepEqual(changesIn(["a", "b", "c"], ["a", "x", "c", "d"]), [{ before: "b", after: "x" }, { before: "", after: "d" }]);
    assert.deepEqual(changesIn(["a"], ["a"]), []);
    assert.deepEqual(changesIn([], ["a"]), [{ before: "", after: "a" }]);
    assert.deepEqual(marked({ before: "Bánh, 15%, 750.000 đ", after: "Bánh, 15%, 600.000 đ" }).map((side) => side.filter(({ changed }) => changed).map(({ text }) => text)), [["750.000"], ["600.000"]]);
    const version = async (ask) => { const job = await scriptedJob(ask, "vi"); return { ask, final: job.final, parts: job.tasks.map(({ file, output }) => ({ file, output })) }; };
    const [old, now] = [await version("Tiệc sinh nhật cho 20 người, 5 triệu"), await version("Tiệc sinh nhật cho 20 người, 4 triệu")];
    assert.deepEqual(compare(old, old, "Kết quả"), []);
    const found = compare(old, now, "Kết quả");
    assert.ok(found.some(({ file }) => file === "tien.csv") && !found.some(({ file }) => file === "di-cho.csv"));
    assert.equal(compare(old, { ...now, parts: now.parts.slice(1) }, "Kết quả").find(({ file }) => file === now.parts[0].file).changes.every(({ after }) => after === ""), true);
    // Through the whole team: the version before a change is kept with the job.
    const { isFinished } = await load("/src/team/past.ts");
    const job = { ...now, lang: "vi", real: false, at: 1, prompt: "", steps: [], before: old };
    assert.ok(isFinished(job));
    for (const before of [null, 3, {}, { ask: "x", final: {}, parts: [] }, { ...old, parts: [1] }]) assert.equal(isFinished({ ...job, before }), false);
  },
  async "a result goes through a link and back, and a bad link does no harm"() {
    const { toResultLink, toCode, fromResultHash, LONGEST } = await load("/src/team/shareResult.ts");
    const { examples } = await load("/src/content/examples.ts");
    const { deflateSync } = await import("fflate");
    const here = { hostname: "x.org", origin: "https://x.org", pathname: "/floor-six/" };
    const of = async (ask, lang) => { const job = await scriptedJob(ask, lang); return { ask, lang, real: false, at: 5, final: job.final, parts: job.tasks.map(({ file, output }) => ({ file, output })), prompt: "secret", steps: [] }; };
    for (const lang of ["vi", "en"]) for (const [, ask] of examples(lang).flat()) {
      const job = await of(ask, lang);
      const link = toResultLink(job, here);
      assert.ok(link && link.length <= LONGEST && /^https:\/\/x\.org\/floor-six\/#result=[\w-]+z$/.test(link), `${ask}: ${link?.length}`);
      assert.deepEqual(fromResultHash(new URL(link).hash, 5), { ...job, prompt: "" }, ask);
    }
    const job = await of("Tổ chức sinh nhật cho 20 người", "vi");
    // Nothing in here repeats, so it does not get shorter.
    let seed = 7;
    const noise = Array.from({ length: 9000 }, () => { seed = (seed * 48271) % 2147483647; return String.fromCharCode(97 + (seed >> 8) % 26); }).join("");
    assert.equal(toResultLink({ ...job, parts: [{ file: "a.md", output: { type: "text", title: "a", body: noise } }] }, here), null, "too long for a link");
    const pack = (value) => `#result=${Buffer.from(deflateSync(new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value)))).toString("base64url")}z`;
    const good = [1, "vi", 0, 0, job.ask, job.final, [["a.md", { type: "text", title: "t", body: "b" }]]];
    assert.equal(fromResultHash(pack(good)).parts.length, 1);
    const put = (at, value) => good.map((one, i) => (i === at ? value : one));
    const table = (rows, columns = ["a", "b"]) => [["a.csv", { type: "table", title: "t", columns, rows, note: "" }]];
    for (const bad of ["", "null", "[]", "{", '{"0":1}', put(0, 2), put(1, "fr"), put(4, ""), put(4, 7), put(5, null), put(5, good[6][0][1]), put(6, null), put(6, [["a.md"]]), put(6, [["a.md", { type: "script" }]]), put(6, [["a.md", job.final]]), put(6, [good[6][0], good[6][0]]), put(6, Array(13).fill(good[6][0])), put(6, table([["1"]])), put(6, table([[]], [])), put(6, [["\u200b ", good[6][0][1]]]), put(6, table([[1, 2]])), put(6, table(Array(401).fill(["1", "2"]))), put(6, table("x")), put(6, [["p", { type: "page", title: "", intro: "", items: [{ name: "x", price: "1" }], button: "", color: "" }]])]) assert.equal(fromResultHash(pack(bad)), "broken", JSON.stringify(bad).slice(0, 80));
    const code = `#result=${toCode(job)}`;
    for (const hash of ["#result=", "#result=z", "#result=!!!z", code.slice(0, -1), `${code.slice(0, 200)}z`, `#result=${"A".repeat(20_000)}z`]) assert.equal(fromResultHash(hash), "broken", hash.slice(0, 30));
    for (const hash of ["", "#plan=x", "#api"]) assert.equal(fromResultHash(hash), null);
    // Names that mean something to the machine, signs nobody sees and broken pairs come out as plain, clean text.
    const keys = fromResultHash(pack(`[1,"vi",0,0,"a\\u202eb\\ud800c\\u2028\\udb40\\udc41d",{"type":"final","title":"<img src=x onerror=alert(1)>","summary":"","review":[],"__proto__":{"evil":1},"constructor":1},[["__proto__",{"type":"text","title":"t","body":"b","toString":1}]]]`));
    assert.deepEqual([keys.ask, keys.final, keys.parts, {}.evil], ["abcd", { type: "final", title: "<img src=x onerror=alert(1)>", summary: "", review: [] }, [{ file: "__proto__", output: { type: "text", title: "t", body: "b" } }], undefined]);
    assert.equal(fromResultHash(pack(`[1,"vi",0,0,"a",${"[".repeat(90_000)}${"]".repeat(90_000)}]`)), "broken", "very deep");
    // A small link that unpacks into a hundred megabytes is stopped on the way.
    const begin = Date.now();
    assert.equal(fromResultHash(pack(`[1,"vi",0,0,"${"a".repeat(5e6)}"]`)), "broken");
    assert.ok(Date.now() - begin < 1500);
    const odd = fromResultHash(pack([1, "vi", 9, 0, "a\u202eb\u0000<img src=x onerror=alert(1)>", { ...job.final, evil: 1, __proto__: { x: 1 } }, [["../../a<b>.md", { type: "poster", headline: "h", lines: [], picture: "constructor", background: "red;}body{display:none" }]]]));
    assert.equal(odd.ask, "ab<img src=x onerror=alert(1)>", "shown as text, without signs that turn it around");
    assert.deepEqual([odd.real, odd.final.evil, odd.parts[0].file, odd.parts[0].output.picture, odd.parts[0].output.background], [false, undefined, "..-..-a-b-.md", "none", "#f2b33d"]);
  },
  async "a vague request asks back with things to press, and only then"() {
    const { askBack } = await load("/src/team/library/ask.ts");
    const { workspace } = await load("/src/content/workspace.ts");
    const { kindOfAsk } = await load("/src/team/library/match.ts");
    for (const [ask, ids] of [["tổ chức tiệc", ["people", "money"]], ["to chuc tiec", ["people", "money"]], ["Plan a party", ["people", "money"]], ["Tiệc tân gia, 5 triệu", ["people"]], ["Đi Đà Lạt", ["days", "people", "money"]], ["A trip to Rome", ["days", "people", "money"]], ["Ôn thi IELTS", ["weeks", "hours"]], ["Mua laptop", ["money"]], ["Buy a phone", ["money"]], ["Quản lý chi tiêu gia đình", ["money"]], ["mở quán cà phê", ["money"]]]) {
      const vi = !/^[A-Z][a-z]+ (?:a|trip)\b/.test(ask);
      const back = askBack(ask, vi ? "vi" : "en");
      assert.equal(back?.kind, "vague", ask);
      assert.deepEqual(back.questions.map(({ id }) => id), ids, ask);
      for (const { choices } of back.questions) assert.ok(choices.length >= 2 && choices.length <= 3 && !choices.some((one) => DAY.test(one)));
    }
    for (const look of looks) for (const ask of workspace(look).ideas) assert.equal(askBack(ask, look.lang), null, `${ask} starts at once`);
    for (const ask of ["Tiệc cho 20 người", "Birthday for 8 kids", "Đi Huế 3 ngày", "Xin việc kế toán", "Ôn thi trước ngày 20/5"]) assert.equal(kindOfAsk(ask) && askBack(ask, /[à-ỹđ]/i.test(ask) ? "vi" : "en"), null, ask);
  },
  async "the answers go into the request, and skipping them writes down what is assumed"() {
    const party = async (then) => {
      const director = office();
      director.askFirst = false;
      await director.listen("tổ chức tiệc");
      assert.equal(director.view.back.kind, "vague");
      assert.equal(director.view.phase, "idle");
      void then(director);
      await until(director, () => director.view.phase === "done");
      assert.equal(director.view.back, null);
      return director;
    };
    const asked = await party((it) => it.answerBack(["20 người", "5 triệu"]));
    assert.equal(asked.view.plan.job.ask, "tổ chức tiệc, 20 người, 5 triệu");
    assert.match(JSON.stringify(asked.papers), /5 triệu/);
    assert.doesNotMatch(asked.view.plan.job.assumed.join(), /Chưa có/);
    const typed = await party((it) => it.listen("khoảng 12 người, 3 triệu"));
    assert.match(typed.view.plan.job.ask, /^tổ chức tiệc, khoảng 12 người, 3 triệu$/);
    const skipped = await party((it) => it.answerBack());
    assert.match(skipped.view.plan.job.assumed.join(), /15 người.*phần trăm/);
    const yes = await party((it) => it.listen("ok"));
    assert.equal(yes.view.plan.job.ask, "tổ chức tiệc");
    const other = office();
    await other.listen("tổ chức tiệc");
    await other.listen("Viết bài thơ tặng mẹ");
    assert.equal(other.view.back.kind, "none", "another job is another job");
  },
  async "forty ways to change a job in one sentence do what they say"() {
    const { revise, partToDrop } = await load("/src/team/revise.ts");
    const vi = "Tổ chức sinh nhật cho 20 người, 5 triệu";
    const en = "Plan a birthday for 20 people with $300";
    const changes = [
      [vi, { "đổi 20 thành 25 người": "25 người, 5 triệu", "doi 20 thanh 25 nguoi": "25 người, 5 triệu", "thêm 5 người": "25 người, 5 triệu", "bớt 5 người": "15 người, 5 triệu", "chỉ 15 người thôi": "15 người, 5 triệu", "tăng lên 30 khách": "30 người, 5 triệu", "rẻ hơn": "20 người, 4 triệu", "rẻ hơn chút nữa": "20 người, 4 triệu", "làm rẻ hơn": "20 người, 4 triệu", "re hon": "20 người, 4 triệu", "tiết kiệm hơn": "20 người, 4 triệu", "giảm 10%": "20 người, 4,5 triệu", "sang hơn": "20 người, 6 triệu", "tăng 20%": "20 người, 6 triệu", "3 triệu": "20 người, 3 triệu", "giảm còn 4 triệu": "20 người, 4 triệu", "giam 2 trieu": "20 người, 3 triệu", "thêm 1 triệu": "20 người, 6 triệu" }],
      [en, { "change 20 to 25": "25 people with $300", "make it 25 people": "25 people with $300", "add 5 people": "25 people with $300", "5 more people": "25 people with $300", "5 fewer people": "15 people with $300", "only 12 guests": "12 people with $300", "cheaper": "20 people with $240", "make it cheaper": "20 people with $240", "cut 10%": "20 people with $270", "nicer": "20 people with $360", "add $50": "20 people with $350", "remove $100": "20 people with $200", "raise it to $500": "20 people with $500" }],
    ];
    let count = 0;
    for (const [ask, said] of changes) for (const [change, end] of Object.entries(said)) {
      count++;
      const next = revise(ask, change)?.ask;
      assert.ok(next?.endsWith(` ${end}`), `${change}: ${next}`);
      const job = await scriptedJob(next, ask === vi ? "vi" : "en");
      const tables = job.tasks.map(({ output }) => sumsOf(output, change)).reduce((all, one) => all + one, 0);
      assert.ok(tables > 0, `${change}: the money adds up`);
      const money = end.split(ask === vi ? ", " : "with ").slice(1).join(", ");
      assert.ok(JSON.stringify(job.tasks.map(({ output }) => output)).includes(money), `${change}: ${money} is in the papers`);
    }
    for (const [ask, lang, said] of [
      [vi, "vi", { "bỏ phần thiệp": /Thiệp/, "không cần thiệp mời": /Thiệp/, "bo phan thiep": /Thiệp/, "bỏ phần chia tiền": /Chia tiền/, "khỏi danh sách khách": /Danh sách/ }],
      [en, "en", { "drop the invitation": /Invitation/, "no need for the guest list": /Guest list/, "skip the money part": /money/, "we don't need the invitation": /Invitation/ }],
    ]) {
      const { tasks } = await scriptedJob(ask, lang);
      for (const [change, title] of Object.entries(said)) { count++; assert.match(partToDrop(tasks, change)?.title ?? "", title, change); }
      for (const change of ["bỏ món thịt", "bỏ phần nhạc", "drop the music", "bỏ 5 người"]) assert.equal(partToDrop(tasks, change), null, change);
    }
    assert.equal(count, 40);
  },
  async "a dropped part is gone from the papers and the prompt, before and after the end"() {
    for (const early of [false, true]) {
      const director = early ? office() : await play("Tổ chức sinh nhật cho 20 người, 5 triệu");
      if (early) {
        director.askFirst = false;
        void director.listen("Tổ chức sinh nhật cho 20 người, 5 triệu");
        await until(director, () => director.view.phase === "working");
      }
      void director.listen("bỏ phần thiệp");
      await until(director, () => director.view.phase === "done" && !director.view.plan.job.tasks.some(({ title }) => /Thiệp/.test(title)));
      assert.match(director.view.plan.job.plan, /^Mình chia 4 phần/);
      assert.doesNotMatch(director.view.plan.job.plan, /[{}]|Thiệp/);
      assert.doesNotMatch(JSON.stringify(director.papers), /thiep|Thiệp mời/, `early: ${early}`);
      void director.listen("rẻ hơn");
      await until(director, () => director.view.phase === "done" && director.view.plan.job.ask.includes("4 triệu"));
      assert.ok(!director.view.plan.job.tasks.some(({ title }) => /Thiệp/.test(title)), "it stays gone after another change");
    }
    const poor = await play("Tổ chức sinh nhật cho 20 người");
    void poor.listen("rẻ hơn");
    await until(poor, () => /chưa có số tiền/.test(JSON.stringify(poor.view.chat)));
  },
  async "jobs are found again without accents, by their parts too"() {
    const { findJobs } = await load("/src/components/History/find.ts");
    const job = (ask, title, file) => ({ ask, final: { type: "final", title }, parts: [{ file, output: { type: "text", title: file } }] });
    const jobs = [job("Đi Đà Lạt 3 ngày", "Chuyến đi", "lich-trinh.csv"), job("Plan a party", "Party", "invitation.md")];
    for (const [text, found] of [["da lat", [0]], ["ĐÀ  ngày", [0]], ["invitation", [1]], ["", [0, 1]], ["da lat party", []]]) assert.deepEqual(findJobs(jobs, text).map((one) => jobs.indexOf(one)), found, text);
  },
  async "the guide never stands on what it points at"() {
    const { placeFor } = await load("/src/components/Welcome/place.ts");
    for (const [width, height] of [[1911, 902], [1280, 720], [360, 740]]) for (let left = 0; left < width - 100; left += 60) for (let top = 60; top < height - 40; top += 40) {
      const target = { left, top, right: left + 100, bottom: top + 40 };
      const card = { width: 300, height: 180 };
      const at = placeFor(target, card, { width, height, top: 48 }, []);
      if (!at) continue;
      assert.ok(at.left >= 7 && at.left + card.width <= width - 7 && at.top >= 48 && at.top + card.height <= height - 7);
      assert.ok(at.left >= target.right || at.left + card.width <= target.left || at.top >= target.bottom || at.top + card.height <= target.top);
    }
  },
  async "ten ready-made plans have nothing to fix, and each runs to the end"() {
    const [{ templates }, { toJob, OWN_LIMIT }, { coach }, { toHash, fromHash }] = await Promise.all(["/src/content/templates.ts", "/src/team/own.ts", "/src/team/coach.ts", "/src/team/share.ts"].map(load));
    for (const lang of ["vi", "en"]) {
      const all = templates(lang);
      assert.equal(all.length, 10);
      assert.equal(new Set(all.map(({ name }) => name)).size, 10);
      for (const { name, plan } of all) {
        assert.ok(plan.parts.length <= OWN_LIMIT && plan.ask.length <= 300 && plan.parts.every(({ title, goal, needs }, i) => title.length <= 60 && goal.length <= 140 && needs.every((id) => plan.parts.slice(0, i).some((part) => part.id === id))), name);
        assert.deepEqual(coach(plan, lang === "vi"), [], name);
        assert.deepEqual(fromHash(toHash(plan)), plan, name);
        const director = office();
        void director.lead(toJob(plan, lang), true);
        await until(director, () => director.view.phase === "done");
        for (const { id } of plan.parts) assert.ok(director.papers[id]?.output, `${name}: ${id}`);
        assert.doesNotMatch(JSON.stringify(director.papers), /undefined|NaN|\[object/, name);
      }
    }
  },
  async "a team kept under a name survives other names and models, and a bad one does no harm"() {
    const teams = await load("/src/team/teams.ts");
    const { STAFF, names, renameAll } = await load("/src/team/staff.ts");
    const first = names();
    const director = office();
    const store = {};
    const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => store[key] ?? null, setItem: (key, value) => { store[key] = value; }, removeItem: (key) => { delete store[key]; } } });
    try {
      // Two of them have swapped names, one works on another model and one stays at home.
      renameAll({ ...first, gather: first.analyse, analyse: first.gather });
      director.setModel("make1", "opus", "gpt");
      director.setHired("make2", false);
      const mine = teams.teamOf(director.view, "  Đội\u202e của  tôi ");
      assert.equal(mine.name, "Đội của tôi");
      teams.saveTeam(mine);
      renameAll(first);
      for (const { id } of STAFF) director.setModel(id, "haiku", "gemini");
      director.setHired("make2", true);
      assert.equal(teams.sameTeam(teams.teamOf(director.view, "x"), mine), false);
      const [kept] = teams.savedTeams();
      assert.deepEqual(kept, mine);
      teams.takeTeam(director, kept);
      assert.ok(teams.sameTeam(teams.teamOf(director.view, "x"), mine));
      assert.deepEqual([names().gather, director.view.models.make1, director.view.makers.make1, director.view.away], [first.analyse, "opus", "gpt", ["make2"]]);
      // A model that is gone, a role nobody knows and a lead who stays at home.
      const old = teams.readTeam({ name: "x", names: { lead: "Mai", ghost: "Boo" }, makers: { lead: "gone", review: "gpt" }, tiers: { lead: "huge" }, away: ["lead", "ghost", "review"] });
      assert.deepEqual([old.names.lead, old.names.review, old.makers.lead, old.makers.review, old.tiers.lead, old.away], ["Mai", first.review, "claude", "gpt", "opus", ["review"]]);
      for (const bad of [null, 1, [], {}, { name: "x" }, { name: "", names: first }, { name: "x", names: { lead: "A", gather: "a" } }]) assert.equal(teams.readTeam(bad), null, JSON.stringify(bad));
      store["floor-six:teams"] = JSON.stringify([null, { name: "x" }, mine]);
      assert.deepEqual(teams.savedTeams(), [mine]);
      for (let i = 0; i < 20; i++) teams.saveTeam({ ...mine, name: `t${i}` });
      assert.equal(teams.savedTeams().length, teams.TEAM_LIMIT);
      assert.equal(teams.dropTeam("t19").some(({ name }) => name === "t19"), false);
      for (const at of [{ hostname: "x.org", origin: "https://x.org", pathname: "/floor-six/team/" }, { hostname: "localhost", origin: "http://localhost", pathname: "/team/" }]) {
        const link = teams.toTeamLink(mine, at);
        assert.match(link, /^https:\/\/[^#]+\/floor-six\/team\/#team=[\w-]+z$/);
        assert.deepEqual(teams.fromTeamHash(new URL(link).hash), mine);
        assert.equal(teams.fromTeamHash(new URL(link).hash.slice(0, -5)), "broken");
      }
      for (const hash of ["#team=", "#team=z", "#team=!!z", "#team=bnVsbAz", `#team=${"A".repeat(5000)}z`]) assert.equal(teams.fromTeamHash(hash), "broken", hash.slice(0, 20));
      assert.equal(teams.fromTeamHash("#plan=x"), null);
      const plans = await load("/src/components/PlanYourOwn/saved.ts");
      const plan = { ask: "a", parts: [{ id: "own-1", title: "t", goal: "g", kind: "make", type: "text", needs: [] }] };
      plans.keepPlan("một", plan);
      plans.keepPlan("một", { ...plan, ask: "b" });
      assert.deepEqual(plans.namedPlans(), [{ name: "một", plan: { ...plan, ask: "b" } }]);
      store["floor-six:plans"] = JSON.stringify([null, 1, { name: "x", plan: { ask: "a", parts: [null] } }, { name: "y", plan }]);
      assert.deepEqual(plans.namedPlans(), [{ name: "y", plan }]);
      assert.deepEqual(plans.dropPlan("y"), []);
    } finally { renameAll(first); if (had) Object.defineProperty(globalThis, "localStorage", had); else delete globalThis.localStorage; }
  },
  async "somebody you add gets a desk, a part and a name, and leaves nothing broken behind"() {
    const { STAFF, owns, putOwn, readOwn, dropOwn, rename, recall } = await load("/src/team/staff.ts");
    const { route, seat, open } = await load("/src/scene/world.ts");
    const { toJob } = await load("/src/team/own.ts");
    const { planOf } = await load("/src/team/share.ts");
    const mit = { name: "Mít", kind: "make", body: "Dịch sang tiếng Anh.", never: "Không đổi tên riêng.", row: 12 };
    const store = {};
    const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => store[key] ?? null, setItem: (key, value) => { store[key] = value; }, removeItem: (key) => { delete store[key]; } } });
    try {
      const director = office();
      assert.equal(director.put({ ...mit, name: "tí" }), null, "a name is somebody else's");
      for (const bad of [{ name: "" }, { body: " " }, { never: "." }, { kind: "lead" }, { row: 4 }]) assert.equal(readOwn({ ...mit, id: "own1", ...bad }), null, JSON.stringify(bad));
      assert.equal(director.put(mit), "own1");
      assert.equal(director.put({ ...mit, name: "Na", kind: "gather" }), "own2");
      assert.equal(director.put({ ...mit, name: "Ổi" }), null, "eight is the most");
      assert.deepEqual([STAFF.length, director.actors.length, director.view.models.own1], [8, 8, "sonnet"]);
      // Everybody can still get from every seat to every other one.
      for (const { id } of STAFF) for (const { id: to } of STAFF) if (id !== to) {
        const path = route(seat(id), seat(to));
        assert.ok(path.slice(0, -1).every(({ x, y }) => open(x, y)) && path.length > 1, `${id} to ${to}`);
      }
      // A prepared job gives each of them one part, and runs to its end.
      director.askFirst = false;
      void director.listen("Khai trương tiệm bánh vào thứ Bảy");
      await until(director, () => director.view.phase === "done");
      const { plan, phase } = director.view;
      assert.equal(phase, "done");
      assert.ok(Object.values(plan.owner).includes("own1") && Object.values(plan.owner).includes("own2"), JSON.stringify(plan.owner));
      assert.ok(director.view.chat.some(({ text }) => text.includes("Mít, người bạn mới thêm")));
      // Gone: the finished job stays, and its parts have somebody to change them.
      director.drop("own1");
      assert.equal(director.view.phase, "done");
      assert.ok(!Object.values(director.view.plan.owner).includes("own1"));
      assert.deepEqual([STAFF.length, director.actors.length], [7, 7]);
      // In a plan of your own you say who it is, and it falls back to the kind when they are gone.
      const own = { ask: "a", parts: [{ id: "own-1", title: "t", goal: "g", kind: "gather", type: "text", needs: [], who: "own2" }, { id: "own-2", title: "u", goal: "g", kind: "make", type: "text", needs: [], who: "own1" }] };
      const job = toJob(own, "vi");
      assert.deepEqual(job.tasks.map(({ who }) => who), ["own2", "make1"]);
      assert.deepEqual(planOf(job).parts.map(({ kind, who }) => [kind, who]), [["gather", "own2"], ["make", undefined]]);
      // Kept with today's name, and back after the page was closed.
      assert.ok(rename("own2", "Bưởi"));
      dropOwn("own2"); store["floor-six:own"] = JSON.stringify([{ ...mit, id: "own2", name: "Bưởi" }]);
      recall();
      assert.deepEqual(owns().map(({ id, name }) => [id, name]), [["own2", "Bưởi"]]);
      assert.equal(putOwn({ ...mit, id: "own2", name: "Bờm" }), false);
    } finally {
      for (const id of ["own1", "own2"]) dropOwn(id);
      if (had) Object.defineProperty(globalThis, "localStorage", had); else delete globalThis.localStorage;
    }
  },
  async "a step that should have been done already is for today, and goes in no calendar"() {
    const { datesOf } = await load("/src/team/export/ics.ts");
    const day = new Date(Date.now() + 10 * 864e5);
    const ask = `Chuyển nhà ngày ${day.getDate()}/${day.getMonth() + 1}`;
    const job = await scriptedJob(ask, "vi");
    assert.match(JSON.stringify(job), /Trước 4 tuần \(đã qua, làm ngay\).*Trước 1 tuần \(\d+\/\d+\)/);
    const dates = datesOf({ ask, lang: "vi", at: Date.now(), parts: job.tasks });
    assert.ok(dates.length >= 4 && dates.every((one) => +one.day >= new Date().setHours(0, 0, 0, 0)));
  },
  async "nothing that was kept or typed is lost when the browser is full, refuses, or another plan comes"() {
    const [teams, plans, { names }] = await Promise.all(["/src/team/teams.ts", "/src/components/PlanYourOwn/saved.ts", "/src/team/staff.ts"].map(load));
    const store = {};
    let refuse = false;
    const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => store[key] ?? null, setItem: (key, value) => { if (refuse) throw new Error("QuotaExceededError"); store[key] = value; } } });
    try {
      const team = { ...teams.teamOf(office().view, "x"), names: names() };
      const plan = (ask) => ({ ask, parts: [{ id: "own-1", title: "t", goal: "g", kind: "make", type: "text", needs: [] }] });
      for (let i = 0; i < 30; i++) { teams.saveTeam({ ...team, name: `t${i}` }); plans.keepPlan(`p${i}`, plan("a")); }
      assert.ok(teams.savedTeams().some(({ name }) => name === "t0") && plans.namedPlans().some(({ name }) => name === "p0"), "the first one is not pushed out");
      assert.equal(plans.keepPlan("p0", plan("b"))[0].plan.ask, "b", "the same name still fits");
      teams.dropTeam("t0");
      refuse = true;
      assert.equal(teams.saveTeam({ ...team, name: "new" }).some(({ name }) => name === "new"), false, "what was refused is not shown as kept");
      assert.equal(plans.dropPlan("p1").some(({ name }) => name === "p1"), true);
      plans.swapIn(plan("ready"), plan("mine"));
      assert.ok(plans.hasAside(), "still there until the page closes");
      assert.equal(plans.swapBack(plan("changed")).ask, "mine");
      assert.equal(plans.swapBack().ask, "changed");
      assert.equal(plans.hasAside(), false);
    } finally { if (had) Object.defineProperty(globalThis, "localStorage", had); else delete globalThis.localStorage; }
  },
  async "a hard word is marked once, and nothing is lost from the text"() {
    const { wordsIn } = await load("/src/components/Word/find.ts");
    for (const [text, words] of [["An agent and two agents use an API key.", ["Agent", "API", "Key"]], ["Chép câu lệnh vào prompt", ["Prompt"]], ["monkey, keyboard, api", []], ["", []]]) {
      const pieces = wordsIn(text);
      assert.equal(pieces.map((one) => one.text).join(""), text);
      assert.deepEqual(pieces.flatMap(({ word }) => word ?? []), words, text);
    }
  },
});
