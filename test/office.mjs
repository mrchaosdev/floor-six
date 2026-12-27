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
  async "a hard word is marked once, and nothing is lost from the text"() {
    const { wordsIn } = await load("/src/components/Word/find.ts");
    for (const [text, words] of [["An agent and two agents use an API key.", ["Agent", "API", "Key"]], ["Chép câu lệnh vào prompt", ["Prompt"]], ["monkey, keyboard, api", []], ["", []]]) {
      const pieces = wordsIn(text);
      assert.equal(pieces.map((one) => one.text).join(""), text);
      assert.deepEqual(pieces.flatMap(({ word }) => word ?? []), words, text);
    }
  },
});
