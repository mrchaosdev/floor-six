import { readFacts } from "./facts";
import { purse, share, shareMoney, table, text, type Built, type Kit } from "./kit";

const sum = (list: number[]) => Math.round(list.reduce((all, one) => all + one, 0) * 100) / 100;
const round = (value: number) => Math.round(value * 100) / 100;

function menu(k: Kit): Built {
  const { f, t, n, m, p } = k;
  const people = f.people ?? 4;
  const evenings = f.days && f.days < 7 ? f.days : 7;
  const every = (word: string) => new RegExp(`(?:/|\\b(?:moi|mot|hang|a|per|every|each)) ?${word}\\b`).test(f.text);
  const [monthly, daily] = [every("(?:thang|month)") || /\bmonthly\b/.test(f.text), every("(?:ngay|day)")];
  const given = purse(f, people);
  // Money for a month or a day is turned into money for these evenings.
  const worked = monthly ? (given * evenings) / 30 : daily ? given * evenings : every("(?:tuan|week)") ? (given * evenings) / 7 : given;
  const total = worked === given ? given : Math.floor(worked / (worked >= 1e5 ? 1e4 : 1)) * (worked >= 1e5 ? 1e4 : 1);
  const meat = [1, 1, 0, 1, 0, 1, 1].slice(0, evenings).reduce((all, one) => all + one, 0);
  const span = evenings === 7 ? t("cả tuần", "for the week") : t(`${n(evenings)} ngày`, `for ${k.s(evenings, "", "day")}`);
  const dinners = k.s(evenings, "bữa tối", "dinner");
  const meals = (count: number, amount: string) => t(`${amount} mỗi bữa, ${n(count)} bữa`, `${amount} a meal, ${k.s(count, "", "meal")}`);
  const off = evenings > 2 ? evenings - 2 : evenings + 2;
  const names = t(["Thịt, cá", "Rau củ", "Gạo, đậu hũ, trứng", "Trái cây", "Gia vị, phát sinh"], ["Meat and fish", "Vegetables", "Rice, tofu, eggs", "Fruit", "Spices and extras"]);
  const weights = [40, 20, 15, 15, 10];
  const money = total ? shareMoney(total, weights) : [];
  const kilos = (grams: number, meals: number) => `${n((grams * meals * people) / 1000)} kg`;
  const rice = [t("Gạo", "Rice"), meals(evenings, "100 g"), kilos(100, evenings)];
  return {
    parts: [
      { id: "have", who: "gather", file: t("trong-bep.csv", "kitchen.csv"), title: t("Bếp còn gì", "What is in the kitchen"), goal: t("Đủ 6 nhóm, nhóm nào cũng có ô ghi cần dùng trước ngày nào", "All 6 groups, each with a use-by date to fill in"),
        out: table(t("Mở tủ xem trước khi đi chợ", "Look before you shop"), t(["Nhóm", "Đang có", "Dùng trước"], ["Group", "What is there", "Use by"]), t(["Thịt, cá", "Trứng, đậu hũ", "Rau củ", "Trái cây", "Gạo, bún, mì", "Gia vị"], ["Meat, fish", "Eggs, tofu", "Vegetables", "Fruit", "Rice, noodles, pasta", "Spices"]).map((name) => [name, "…", "…"]), t("Ghi thêm ai trong nhà dị ứng hoặc kiêng món gì.", "Add who is allergic to something or does not eat it.")) },
      { id: "menu", who: "make1", needs: ["have"], file: t("thuc-don.csv", "menu.csv"), title: t(`Bữa tối ${n(evenings)} ngày`, `Dinner for ${k.s(evenings, "", "day")}`), goal: evenings === 1 ? t("Có một món chính và một món rau", "One main dish and one vegetable") : t(`Đủ ${n(evenings)} ngày, không món chính nào lặp lại`, `All ${n(evenings)} days, and no main dish twice`),
        out: table(evenings === 7 ? t("Bữa tối trong tuần", "Dinners this week") : t(`Bữa tối ${n(evenings)} ngày`, `Dinner for ${k.s(evenings, "", "day")}`), t(["Ngày", "Món chính", "Rau, canh"], ["Day", "Main", "On the side"]), t([
          ["Thứ Hai", "Thịt kho", "Rau muống luộc, nước rau dầm sấu"], ["Thứ Ba", "Cá chiên sốt cà", "Canh cải xanh"], ["Thứ Tư", "Đậu hũ sốt nấm", "Canh bí đỏ"], ["Thứ Năm", "Gà rang gừng", "Bắp cải xào"], ["Thứ Sáu", "Trứng chiên hành", "Canh chua rau"], ["Thứ Bảy", "Bò xào cần tỏi", "Canh rau ngót"], ["Chủ nhật", "Cá kho", "Dưa leo, canh mồng tơi"],
        ], [
          ["Monday", "Roast chicken, rice", "Green beans"], ["Tuesday", "Baked fish, rice", "Broccoli"], ["Wednesday", "Tofu and mushroom stir-fry, rice", "Cucumber salad"], ["Thursday", "Beef stew, rice", "Carrots"], ["Friday", "Omelette with herbs, fried rice", "Tomato salad"], ["Saturday", "Pork with ginger, rice", "Cabbage"], ["Sunday", "Fish curry, rice", "Spinach"],
        ]).slice(0, evenings).map((row, i) => (evenings === 7 ? row : [t(`Ngày ${i + 1}`, `Day ${i + 1}`), ...row.slice(1)])), t("Đổi chỗ các ngày thoải mái. Món nào dùng đồ sắp hết hạn thì nấu trước.", "Swap the days as you like. Cook first what has to be used first.")) },
      { id: "shopping", who: "analyse", needs: ["menu"], file: t("di-cho.csv", "shopping.csv"), title: t("Đi chợ bao nhiêu", "How much to buy"), goal: t(`Số lượng đúng cho ${n(people)} người ăn ${dinners}`, `The right amounts for ${k.s(people, "", "person").replace("persons", "people")} and ${dinners}`),
        out: table(t(`Cho ${n(people)} người, ${dinners}`, `For ${k.s(people, "", "person").replace("persons", "people")}, ${dinners}`), t(["Thứ cần mua", "Mỗi người", evenings === 7 ? "Cả tuần" : "Tất cả"], ["To buy", "Each person", evenings === 7 ? "All week" : "Together"]), [rice,
          [t("Thịt, cá", "Meat, fish"), meals(meat, "120 g"), kilos(120, meat)], [t("Rau củ", "Vegetables"), meals(evenings, "200 g"), kilos(200, evenings)], ...(evenings > 2 ? [[t("Đậu hũ", "Tofu"), t("150 g, 1 bữa", "150 g, 1 meal"), kilos(150, 1)]] : []), ...(evenings > 4 ? [[t("Trứng", "Eggs"), t("2 quả, 1 bữa", "2, one meal"), n(people * 2)]] : [])],
        t("Đây là mức ước chừng để đi chợ. Trừ những gì trong bếp đang có. Nhà có trẻ nhỏ thì mua ít hơn.", "Rough amounts for shopping. Take off what you already have. With small children, buy less.")),
        slip: [t(`Gạo đang tính ${n(off)} bữa, phải là ${n(evenings)} bữa`, `The rice is for ${k.s(off, "", "dinner")}, and there ${evenings === 1 ? "is" : "are"} ${n(evenings)}`), [rice[0], rice[1], kilos(100, off)], rice] },
      { id: "money", who: "make2", file: t("tien-cho.csv", "money.csv"), title: t(`Tiền chợ ${span}`, `Food money ${span}`), goal: total ? t(`5 nhóm cộng lại đúng ${m(total)}`, `The 5 groups add up to ${m(total)}`) : t("5 nhóm cộng lại đúng 100%", "The 5 groups add up to 100%"),
        out: table(t("Chia tiền chợ", "Sharing out the food money"), t(["Nhóm", "Phần", "Tiền", "Đã tiêu"], ["Group", "Share", "Money", "Spent"]), [...names.map((name, i) => [name, `${weights[i]}%`, total ? m(money[i]) : "…", "…"]), [t("Tổng", "Total"), "100%", total ? m(total) : "…", "…"]], t("Tỉ lệ là gợi ý. Đi chợ về ghi số thật, lần sau sửa lại.", "The shares are a suggestion. Write down the real numbers and change them next time.")) },
    ],
    assumed: [f.people ? "" : t("Chưa rõ mấy người nên tính cho 4", "You did not say how many, so this is for 4"), t("Chỉ tính bữa tối", "Only dinners are counted"), !monthly && ((f.weeks ?? 0) > 1 || (f.days ?? 0) > 7) ? t("Đây là một tuần. Tuần sau dùng lại, đổi chỗ vài món", "This is one week. Use it again next week and swap a few dishes") : "",
      !total ? "" : monthly ? t(`${m(given)} một tháng, tính 30 ngày, thì ${n(evenings)} ngày được ${m(total)}`, `${m(given)} a month, counted as 30 days, is ${m(total)} for ${k.s(evenings, "", "day")}`) : t(`${m(total)} là tiền chợ ${evenings === 7 ? "cho một tuần" : `cho ${n(evenings)} ngày`}`, `${m(total)} is the food money ${evenings === 7 ? "for one week" : span}`)],
    summary: p(t(`${dinners[0].toUpperCase()}${dinners.slice(1)} cho ${n(people)} người${evenings > 1 ? ", không món chính nào lặp lại" : ""}. Cần khoảng ${kilos(120, meat)} thịt cá và ${kilos(200, evenings)} rau củ.`, `${dinners} for ${n(people)}${evenings > 1 ? ", no main dish twice" : ""}. You need about ${kilos(120, meat)} of meat and fish and ${kilos(200, evenings)} of vegetables.`), total ? t(`Chợ trong ${m(total)}, riêng thịt cá ${m(money[0])}.`, `Stay within ${m(total)}, with ${m(money[0])} for meat and fish.`) : ""),
    todo: [t("Đổi những món nhà bạn không ăn.", "Change what your family does not eat."), t("Ai có bệnh phải ăn kiêng thì hỏi bác sĩ hoặc chuyên gia dinh dưỡng, đừng theo bảng này.", "Anyone on a diet for an illness should ask a doctor or dietitian, not follow this sheet.")],
  };
}

function health(k: Kit): Built {
  const { t, n, m, f, at, p, date } = k;
  const people = f.people ?? 1;
  const morning = [t("Sáng đi khám", "That morning"), t("Ăn uống theo đúng lời nơi khám dặn, mang đủ giấy tờ", "Eat and drink only as the clinic told you, take your papers"), "…"];
  return {
    parts: [
      { id: "ask", who: "gather", file: t("hoi-noi-kham.csv", "ask-the-clinic.csv"), title: t("Gọi hỏi nơi khám", "Call the clinic"), goal: t("6 câu, câu nào cũng có ô ghi trả lời", "6 questions, each with room for the answer"),
        out: table(t("Hỏi trước khi đặt lịch", "Ask before you book"), t(["Câu hỏi", "Trả lời", "Để làm gì"], ["Question", "Answer", "Why"]), t([
          ["Gói khám gồm những mục nào?", "…", "So giữa các nơi"], ["Tổng tiền, có khoản nào tính thêm?", "…", "Khỏi bất ngờ khi trả tiền"], ["Có dùng bảo hiểm được không?", "…", "Biết phần mình phải trả"], ["Trước khi khám có phải nhịn ăn, ngưng gì không?", "…", "Khỏi phải đi lại"], ["Đang uống thuốc hằng ngày thì sao?", "…", "Không tự ý ngưng thuốc"], ["Bao giờ có kết quả, ai giải thích?", "…", "Có người đọc cùng mình"],
        ], [
          ["What does the check include?", "…", "To compare clinics"], ["What is the full price? Any extras?", "…", "No surprise at the desk"], ["Does my insurance cover it?", "…", "To know your share"], ["Must I fast or stop anything before?", "…", "So you do not go twice"], ["What about my daily medicine?", "…", "Never stop it on your own"], ["When are the results ready, and who explains them?", "…", "So somebody reads them with you"],
        ])) },
      { id: "sheet", who: "make1", file: t("to-khai.csv", "about-me.csv"), title: t("Tờ mang theo cho bác sĩ", "A sheet for the doctor"), goal: t("7 mục, mỗi mục một dòng để ghi", "7 lines to fill in, one for each thing"),
        out: table(t("Ghi ở nhà cho khỏi quên", "Fill it in at home"), t(["Mục", "Ghi ở đây"], ["About", "Write here"]), t(["Thuốc và thực phẩm chức năng đang dùng", "Dị ứng", "Bệnh từng mắc, từng mổ", "Bệnh trong gia đình", "Vắc-xin đã tiêm", "Điều khác thường gần đây, từ bao giờ", "Kết quả khám lần trước"], ["Medicines and supplements you take", "Allergies", "Past illnesses and operations", "Illnesses in the family", "Vaccines you have had", "Anything unusual lately, and since when", "Results of the last check"]).map((line) => [line, "…"])) },
      { id: "day", who: "analyse", needs: ["ask"], file: t("lich-kham.csv", "timeline.csv"), title: t("Trước, trong và sau buổi khám", "Before, on the day and after"), goal: t("6 mốc theo đúng thứ tự, mốc nào cũng có một việc", "6 moments in order, each with something to do"),
        out: table(t(`Ngày khám: ${date}`, `The day: ${date}`), t(["Khi nào", "Làm gì", "Xong?"], ["When", "What to do", "Done?"]), [
          [at(t("Trước 2 tuần", "2 weeks before"), -14), t("Gọi 2 nơi, đặt lịch một nơi", "Call 2 clinics, book one"), "…"], [at(t("Trước 3 ngày", "3 days before"), -3), t("Điền tờ mang theo, tìm kết quả lần trước", "Fill in the sheet, find the last results"), "…"], [at(t("Trước 1 ngày", "1 day before"), -1), t("Xem lại lời dặn, soạn giấy tờ, ngủ sớm", "Read the instructions again, pack your papers, sleep early"), "…"],
          morning, [t("Lúc gặp bác sĩ", "With the doctor"), t("Đưa tờ mang theo, hỏi 6 câu, ghi lại lời dặn", "Hand over the sheet, ask the 6 questions, take notes"), "…"], [at(t("Sau 7 ngày", "7 days after"), 7), t("Có kết quả chưa? Chưa thì gọi hỏi, có thì cất một bản", "Results there? If not, call. If so, keep a copy"), "…"],
        ]),
        slip: [t("Ăn sáng như thường là sai nếu nơi khám dặn nhịn. Phải theo lời họ dặn", "A normal breakfast is wrong if the clinic told you to fast. Follow what they say"), [morning[0], t("Ăn sáng như mọi ngày rồi đi", "Have breakfast as usual, then go"), "…"], morning] },
      { id: "doctor", who: "make2", file: t("hoi-bac-si.md", "ask-the-doctor.md"), title: t("Hỏi bác sĩ", "Ask the doctor"), goal: t("6 câu hỏi đọc lên được ngay", "6 questions ready to read out"),
        out: text(t("Sáu câu hỏi bác sĩ", "Six questions for the doctor"), ...t(["1. Với tuổi và sức khỏe của tôi, tôi nên khám thêm gì, bỏ bớt gì?", "2. Kết quả nào cần để ý, nghĩa là gì?", "3. Tôi có phải làm thêm xét nghiệm không, để biết điều gì?", "4. Tôi nên thay đổi điều gì trước tiên?", "5. Dấu hiệu nào thì phải đi khám ngay?", "6. Bao giờ khám lại?", "Bác sĩ nói nhanh quá thì xin nói lại, hoặc xin viết ra giấy. Đi cùng một người nhà thì càng tốt."],
          ["1. At my age and with my health, what should I add or leave out?", "2. Which results need attention, and what do they mean?", "3. Do I need another test, and what would it show?", "4. What should I change first?", "5. What signs mean I should come back at once?", "6. When is the next check?", "If it goes too fast, ask the doctor to say it again or write it down. Bringing someone along helps."])) },
    ],
    assumed: [t("Bạn đang khỏe và khám định kỳ", "You feel well and this is a regular check"), people > 1 ? t(`${n(people)} người đi khám, mỗi người một tờ mang theo`, `${n(people)} people go, each with a sheet of their own`) : "", f.money ? t(`${m(f.money.value)} là mức muốn chi, hỏi giá trước khi đặt`, `${m(f.money.value)} is what you want to spend. Ask the price before you book`) : ""],
    summary: p(t("Gọi hỏi hai nơi, đặt lịch, rồi ghi sẵn tờ mang theo để bác sĩ biết về bạn.", "Call two clinics, book one, then fill in the sheet that tells the doctor about you."), t("Bản này không nói bạn cần khám mục nào, cũng không đọc kết quả thay bác sĩ.", "This does not say which tests you need, and it cannot read results for you. A doctor does that.")),
    todo: [t("Đang đau hay thấy khác thường thì đi khám ngay, đừng chờ tới lịch. Nguy cấp thì gọi 115.", "In pain, or something feels wrong? See a doctor now, do not wait for this date. In an emergency call your emergency number."), t("Hỏi nơi khám về ăn uống và thuốc đang dùng.", "Ask the clinic about food and your medicine."), ...(people > 1 ? [t(`In tờ mang theo ${n(people)} bản, hỏi giá cho cả ${n(people)} người.`, `Print the sheet for the doctor ${n(people)} times, and ask the price for all ${n(people)}.`)] : [])],
  };
}

function debt(k: Kit): Built {
  const { f, t, n, m, p } = k;
  // “Nợ 60 triệu, mỗi tháng trả 5 triệu”: one is the debt, the other is what they can pay.
  const amount = "(?:[$€£] ?)?\\d+(?:[.,]\\d+)*(?: ?(?:trieu|tr|ty|nghin|ngan|cu|k|dong|vnd|d|usd|dollars?|euros?|pounds?)\\b(?: ruoi)?)?";
  const paid = new RegExp(`\\b(?:moi|hang) thang (?:\\w+ ){0,3}?(${amount})(?! ?(?:%|nam|thang|years?|months?))`).exec(f.text) ?? new RegExp(`(${amount}) ?(?:/|(?:moi|hang|mot|a|per|every|each) )(?:thang|month)\\b`).exec(f.text) ?? new RegExp(`(${amount}) monthly\\b`).exec(f.text);
  const cut = (from: number, to: number) => readFacts(f.raw.slice(from, to), f.lang).money?.value ?? 0;
  const from = paid ? paid.index + paid[0].indexOf(paid[1]) : 0;
  const pay = paid ? cut(from, from + paid[1].length) : 0;
  const total = pay ? cut(0, paid!.index) || cut(paid!.index + paid![0].length, f.raw.length) : f.money?.value ?? 0;
  const said = /(\d+(?:[.,]\d+)?) ?%(?: ?(?:\/|mot|moi|a|per|every)? ?(thang|month))?/.exec(f.text);
  const rate = said ? Math.min(400, Number(said[1].replace(",", ".")) * (said[2] ? 12 : 1)) : 0;
  const grows = rate / 1200;
  const months = Number(/(?<![\d.,])(\d{1,3}) ?(?:thang|months?)\b/.exec(f.text)?.[1] ?? 0) || Number(/(?<![\d.,])(\d{1,2}) ?(?:nam|years?)\b/.exec(f.text)?.[1] ?? 0) * 12;
  const own = Math.min(600, months || (/\b(?:tuan|weeks?)\b/.test(f.text) && f.weeks ? Math.max(1, Math.round(f.weeks / 4)) : 12));
  const step = total >= 1e6 ? 1000 : 1;
  /** What is left after each month, until it is gone or 50 years have passed. */
  const left = [total];
  if (pay && total) while (left.at(-1)! > 0 && left.length <= 600) left.push(Math.max(0, left.at(-1)! * (1 + grows) - pay));
  const stuck = Boolean(pay && total) && left.at(-1)! > 0;
  const needed = left.length - 1;
  const spans = pay && total && !stuck ? [...new Set([Math.ceil(needed / 3), Math.ceil((needed * 2) / 3), needed])] : pay && !months ? [6, 12, 24] : own % 6 || own > 24 ? [Math.max(1, Math.ceil(own / 2)), own + (own < 2 ? 1 : 0), own * 2 + (own < 2 ? 1 : 0)] : [6, 12, 24];
  /** A little more than the sum, in an amount people would pay. */
  const monthly = (count: number) => Math.ceil((grows ? (total * grows) / (1 - (1 + grows) ** -count) : total / count) / step - 1e-9) * step;
  const neat = (value: number) => Math.round(value / step) * step;
  const spanOf = (count: number) => k.s(count, "tháng", "month");
  const interest = neat(total * grows);
  const card = t(["Thẻ tín dụng", "10.000.000 đ", "36%", "300.000 đ"], ["Credit card", "$1,000", "24%", "$20"]);
  const wrong = [...card.slice(0, 3), t("3.600.000 đ", "$240")];
  return {
    parts: [
      { id: "list", who: "gather", file: t("cac-khoan-no.csv", "debts.csv"), title: t("Đang nợ những gì", "What you owe"), goal: t("Đủ 5 loại nợ, mỗi khoản có số còn nợ và lãi", "All 5 kinds of debt, each with what is left and the interest"),
        out: table(t("Ghi hết ra một chỗ", "All of it in one place"), t(["Khoản nợ", "Còn nợ", "Lãi một năm", "Phải trả mỗi tháng"], ["Debt", "Left to pay", "Interest a year", "Due each month"]), t(["Thẻ tín dụng", "Vay ngân hàng, công ty tài chính", "Mua trả góp", "Người thân, bạn bè", "Khoản khác"], ["Credit cards", "Bank or other loans", "Bought in instalments", "Family and friends", "Anything else"]).map((name) => [name, "…", "…", "…"]), t("Lấy số từ hợp đồng, app ngân hàng hoặc gọi hỏi. Lãi ghi theo tháng thì nhân 12.", "Take the numbers from the contract, your bank app or a call. Interest given by the month? Multiply by 12.")) },
      { id: "order", who: "analyse", needs: ["list"], file: t("tra-truoc.csv", "which-first.csv"), title: t("Trả khoản nào trước", "Which to pay first"), goal: t("Đủ 3 khoản ví dụ, xếp lãi cao lên trước, tiền lãi một tháng tính lại vẫn đúng", "3 example debts, highest interest first, with the right interest for a month"),
        out: table(t("Lãi cao nhất trả thêm trước (số ví dụ)", "Highest interest first (example numbers)"), t(["Khoản nợ", "Còn nợ", "Lãi một năm", "Lãi một tháng"], ["Debt", "Left to pay", "Interest a year", "Interest a month"]), t([card, ["Vay tiêu dùng", "20.000.000 đ", "24%", "400.000 đ"], ["Mua trả góp", "6.000.000 đ", "12%", "60.000 đ"], ["Tổng", "36.000.000 đ", "", "760.000 đ"]], [card, ["Loan", "$3,000", "12%", "$30"], ["Instalments", "$600", "10%", "$5"], ["Total", "$4,600", "", "$55"]]),
          t("Khoản nào cũng trả đủ mức phải trả. Còn dư đồng nào thì dồn vào khoản đứng đầu. Xong khoản đó thì dồn tiếp xuống khoản dưới.", "Pay what is due on every debt. Put anything extra on the first one. When it is gone, move on to the next.")),
        slip: [t("Đó là lãi cả năm. Lãi một tháng phải chia cho 12", "That is the interest for a year. For a month, divide by 12"), wrong, card] },
      { id: "pace", who: "make1", file: t("bao-lau.csv", "how-long.csv"), title: t("Bao lâu thì xong", "How long it takes"), goal: pay ? t(`${spans.length} mốc, mốc nào cũng tính lại được`, `${k.s(spans.length, "", "stop")} on the way, each easy to work out again`) : t(`3 cách trả để so: ${spans.join(", ")} tháng`, `3 ways to compare: ${spans.join(", ")} months`),
        out: table(t(`${total ? `Nợ ${m(total)}` : pay ? "" : "Tự điền số của bạn"}${rate ? `, lãi ${n(rate)}% một năm` : ""}${pay ? `${total ? ", mỗi" : "Mỗi"} tháng trả ${m(pay)}` : ""}`, `${total ? `Owing ${m(total)}` : pay ? "" : "Fill in your numbers"}${rate ? ` at ${n(rate)}% a year` : ""}${pay ? `${total ? ", paying" : "Paying"} ${m(pay)} a month` : ""}`), pay ? t(["Sau", "Đã trả", "Còn nợ"], ["After", "Paid", "Left"]) : t(["Muốn xong trong", grows ? "Mỗi tháng, gồm lãi" : "Mỗi tháng trả gốc", "Trả nổi không?"], ["Done in", grows ? "Each month, with interest" : "Each month, without interest", "Can you?"]),
          spans.map((count) => { const last = Boolean(total) && !stuck && count === needed; return [spanOf(count), pay ? m(last ? neat(pay * (count - 1) + left[count - 1] * (1 + grows)) : round(pay * count)) : total ? m(monthly(count)) : "…", pay && total ? m(neat(left[count] ?? 0)) : "…"]; }),
          grows ? t("Tính lãi trên số còn nợ, chưa có phí. Nơi cho vay có thể tính khác, nên xin họ bảng trả nợ.", "Interest is counted on what is left, without fees. The lender may count another way, so ask for a schedule.") : t("Chưa tính lãi. Số thật cao hơn, nên hỏi nơi cho vay bảng trả nợ.", "Interest is not in here. The real numbers are higher, so ask the lender for a schedule.")) },
      { id: "call", who: "make2", file: t("goi-noi-cho-vay.md", "call-the-lender.md"), title: t("Nói chuyện với nơi cho vay", "Talk to the lender"), goal: t("5 câu hỏi và 3 điều không được làm", "5 questions and 3 things never to do"),
        out: text(t("Gọi trước khi trễ hạn", "Call before you are late"), ...t(["“Tôi muốn trả cho xong khoản này. Nhờ anh chị cho biết:”", "1. Tôi còn nợ bao nhiêu, gồm gốc, lãi và phí?", "2. Trả trước hạn có mất phí không?", "3. Có giảm lãi hoặc kéo dài để mỗi tháng nhẹ hơn không? Tổng phải trả tăng bao nhiêu?", "4. Trễ hạn thì bị tính thế nào?", "5. Gửi cho tôi bằng văn bản được không?", "Đừng làm:", "✗ Vay chỗ lãi cao hơn để trả chỗ cũ", "✗ Trả phí trước cho người lạ hứa xóa nợ", "✗ Đưa mã OTP hoặc mật khẩu cho bất kỳ ai"],
          ["“I want to pay this off. Please tell me:”", "1. How much do I owe in all: the loan, the interest and the fees?", "2. Is there a charge for paying early?", "3. Can the interest go down, or the payments be spread out? How much more would I pay in all?", "4. What happens if a payment is late?", "5. Can you send me this in writing?", "Never:", "✗ Borrow at a higher rate to pay an old debt", "✗ Pay a stranger up front who promises to clear your debts", "✗ Give a code or password to anyone"])) },
    ],
    assumed: [pay ? t(`${m(pay)} là số trả được mỗi tháng`, `${m(pay)} is what you can pay each month`) : "", total ? t(`${m(total)} là tất cả số đang nợ`, `${m(total)} is everything you owe`) : pay ? "" : t("Chưa có số nợ nên để trống", "No amount given, so the numbers are left empty")],
    summary: p(t("Ghi hết các khoản nợ ra, trả đủ mức phải trả, tiền dư dồn vào khoản lãi cao nhất.", "Write down every debt, pay what is due on each, and put anything extra on the one with the highest interest."), stuck ? t(`Mỗi tháng ${m(pay)} chưa đủ để nợ giảm, vì riêng tiền lãi đã khoảng ${m(interest)}. Gọi nơi cho vay hỏi giảm lãi trước.`, `${m(pay)} a month does not bring the debt down: the interest alone is about ${m(interest)}. Call the lender about a lower rate first.`)
      : pay && total ? t(`Nợ ${m(total)}, mỗi tháng trả ${m(pay)} thì khoảng ${n(needed)} tháng là xong, ${grows ? "đã tính lãi, chưa tính phí" : "chưa tính lãi"}.`, `Owing ${m(total)} and paying ${m(pay)} a month, you are done in about ${spanOf(needed)}, ${grows ? "with interest, before fees" : "before interest"}.`)
      : total ? t(`Muốn xong ${m(total)} trong ${n(own)} tháng thì mỗi tháng cần ${grows ? "khoảng" : "ít nhất"} ${m(monthly(own))}, ${grows ? "đã tính lãi, chưa tính phí" : "chưa tính lãi"}.`, `To clear ${m(total)} in ${spanOf(own)} you need ${grows ? "about" : "at least"} ${m(monthly(own))} a month, ${grows ? "with interest, before fees" : "before interest"}.`)
      : pay ? t(`Mỗi tháng ${m(pay)} thì sau ${n(12)} tháng trả được ${m(round(pay * 12))}, gồm cả phần lãi.`, `${m(pay)} a month is ${m(round(pay * 12))} in ${n(12)} months, and part of that is interest.`) : ""),
    todo: [t("Lấy đúng số nợ và lãi từ nơi cho vay. Số trong bảng “Trả khoản nào trước” chỉ là ví dụ.", "Get the real amounts and interest from the lender. The numbers in “Which to pay first” are only an example."), t("Bị đe dọa, hoặc không trả nổi mức tối thiểu, thì tìm luật sư hoặc nơi tư vấn nợ đáng tin.", "If you are threatened or cannot pay even what is due, see a lawyer or a debt advice service you trust.")],
  };
}

function rent(k: Kit): Built {
  const { f, t, n, m, p } = k;
  const people = f.people ?? 2;
  const price = f.money ? (f.money.each ? round(f.money.value * people) : f.money.value) : 0;
  const times = [1, 1, 0.1, 0.2];
  const names = t(["Tiền nhà tháng đầu", "Tiền cọc (ví dụ 1 tháng)", "Điện, nước, mạng", "Dọn đồ, sắm thêm"], ["First month", "Deposit (say 1 month)", "Power, water, internet", "Moving, things to buy"]);
  const money = times.map((time) => round(price * time));
  const right = [t("Tổng", "Total"), n(sum(times)), price ? m(sum(money)) : "…"];
  return {
    parts: [
      { id: "need", who: "gather", file: t("can-gi.csv", "needs.csv"), title: t("Cần nhà thế nào", "What you need"), goal: t("6 câu, câu nào cũng có ô bắt buộc hay không", "6 questions, each marked as a must or not"),
        out: table(t("Trả lời trước khi đi xem", "Answer before you go and look"), t(["Câu hỏi", "Trả lời", "Bắt buộc?"], ["Question", "Answer", "A must?"]), t(["Ở mấy người, mấy phòng?", "Đi làm, đi học tối đa bao nhiêu phút?", "Có chỗ để xe không?", "Được nấu ăn, nuôi thú không?", "Giờ giấc có tự do không?", "Ở ít nhất bao lâu?"], ["How many people and rooms?", "How many minutes to work or school?", "Is there parking?", "Are cooking and pets allowed?", "Can you come and go at any hour?", "How long will you stay?"]).map((line, i) => [line, i ? "…" : t(`${n(people)} người`, `${n(people)} ${people === 1 ? "person" : "people"}`), "…"])) },
      { id: "cost", who: "analyse", file: t("tien-ban-dau.csv", "first-costs.csv"), title: t("Tiền cần lúc dọn vào", "Money to move in"), goal: t("4 khoản cộng lại đúng tổng, không quên tiền cọc", "The 4 costs add up, and the deposit is in there"),
        out: table(t("Tháng đầu tốn hơn tiền nhà", "The first month costs more than the rent"), t(["Khoản", "Mấy tháng tiền nhà", "Tiền"], ["For", "Months of rent", "Money"]), [...names.map((name, i) => [name, n(times[i]), price ? m(money[i]) : "…"]), right], t("Tiền cọc, điện nước mỗi nơi mỗi khác. Hỏi chủ nhà rồi sửa lại.", "Deposits and bills differ from place to place. Ask, then change the numbers.")),
        slip: [t("Tổng còn thiếu tiền cọc", "The total leaves out the deposit"), [right[0], n(1.3), price ? m(round(sum(money) - money[1])) : "…"], right] },
      { id: "visit", who: "make1", needs: ["need"], file: t("di-xem-nha.csv", "viewing.csv"), title: t("Đi xem nhà", "At the viewing"), goal: t("8 điều để xem, có cột cho 2 nhà", "8 things to look at, with a column for 2 places"),
        out: table(t("Xem tận nơi, chấm từng dòng", "Go there and tick each line"), t(["Xem gì", "Nhà A", "Nhà B"], ["Look at", "Place A", "Place B"]), t(["Mở vòi nước, xả bồn cầu", "Cắm thử ổ điện, bật đèn", "Tường, trần có vết ẩm không", "Khóa cửa, cửa sổ, lối thoát hiểm", "Đứng im 2 phút nghe tiếng ồn", "Sóng điện thoại, mạng", "Đường vào lúc tối và lúc mưa", "Hỏi một người hàng xóm"], ["Run the taps, flush the toilet", "Try the sockets and lights", "Damp marks on walls or ceiling", "Locks, windows, a way out in a fire", "Stand still for 2 minutes and listen", "Phone signal and internet", "The street at night and in the rain", "Ask one neighbour"]).map((line) => [line, "…", "…"])) },
      { id: "sign", who: "make2", file: t("truoc-khi-coc.md", "before-you-pay.md"), title: t("Trước khi đặt cọc", "Before you pay a deposit"), goal: t("7 câu hỏi chủ nhà và 3 việc làm trước khi ký", "7 questions for the owner and 3 things to do before signing"),
        out: text(t("Hỏi rõ rồi mới đưa tiền", "Ask first, pay after"), ...t(["1. Ai đứng tên nhà? Cho tôi xem giấy tờ.", "2. Tiền nhà gồm những gì? Điện, nước tính thế nào?", "3. Cọc bao nhiêu, khi nào trả lại, trừ trong trường hợp nào?", "4. Đồ gì để lại, hỏng thì ai sửa?", "5. Báo trước bao lâu nếu dọn đi hoặc tăng giá?", "6. Đăng ký tạm trú thì ai làm?", "7. Những điều này ghi vào hợp đồng được không?", "Trước khi ký:", "□ Chụp ảnh từng phòng, số điện, số nước", "□ Đọc hết hợp đồng, giữ một bản có chữ ký", "□ Đưa cọc thì lấy giấy nhận tiền ghi ngày và số tiền", "Chưa xem nhà tận nơi thì đừng chuyển khoản, dù người ta giục."],
          ["1. Who owns the place? May I see the papers?", "2. What is in the rent? How are power and water charged?", "3. How much is the deposit, when do I get it back, and what can be taken off?", "4. What stays in the home, and who repairs it?", "5. How much notice for moving out or a higher rent?", "6. Do I have to register my address, and who does it?", "7. Can all of this go into the contract?", "Before you sign:", "□ Take photos of every room and the meters", "□ Read the whole contract and keep a signed copy", "□ Get a dated receipt for the deposit", "Never send money for a place you have not seen, however much they rush you."])) },
    ],
    assumed: [f.people ? "" : t("Chưa rõ mấy người nên tính cho 2", "You did not say how many, so this is for 2"), price ? t(`${m(price)} là tiền nhà cao nhất mỗi tháng`, `${m(price)} is the most you want to pay a month`) : t("Chưa có giá nên cột tiền để trống", "No price given, so the money column is empty")],
    summary: p(price ? t(`Nhà ${m(price)} một tháng thì lúc dọn vào cần khoảng ${m(sum(money))}, vì còn tiền cọc và đồ dùng.`, `For a place at ${m(price)} a month you need about ${m(sum(money))} to move in, with the deposit and the first bills.`) : t("Lúc dọn vào cần khoảng 2,3 tháng tiền nhà, vì còn tiền cọc và đồ dùng.", "To move in you need about 2.3 months of rent, with the deposit and the first bills."), t("Xem ít nhất hai nhà bằng cùng một bảng, rồi mới đặt cọc.", "See at least two places with the same sheet before you pay a deposit.")),
    todo: [t("Hỏi chủ nhà mức cọc thật rồi sửa bảng tiền.", "Ask for the real deposit and change the costs."), t("Đây không phải tư vấn pháp lý. Có điều khoản chưa hiểu thì nhờ luật sư hoặc người rành hợp đồng đọc trước khi ký.", "This is not legal advice. If a clause is not clear, have a lawyer or tenants' service read it before you sign.")],
  };
}

function repair(k: Kit): Built {
  const { f, t, n, m, p } = k;
  const total = f.money?.value ?? 0;
  const weights = [40, 35, 10, 15];
  const money = total ? shareMoney(total, weights) : [];
  const names = t(["Vật liệu", "Tiền công", "Che chắn, dọn dẹp, chở đồ bỏ", "Phát sinh"], ["Materials", "Work", "Covering, cleaning, waste", "Surprises"]);
  const row = (i: number) => [names[i], `${weights[i]}%`, total ? m(money[i]) : "…"];
  const days = f.days ?? (f.weeks ? f.weeks * 7 : 14);
  const spans = share(days, [2, 1, 4, 3, 3, 1]);
  const steps = t([["Chốt việc và giá", "Có giấy ghi việc, giá, ngày xong"], ["Dọn đồ, che chắn", "Phòng trống, đồ còn lại đã phủ kín"], ["Chống thấm, điện, nước, phần hỏng", "Đã thử nước, thử điện, chụp ảnh trước khi lấp"], ["Trát, lát, lắp", "Phẳng, chắc, không rỗng"], ["Sơn, hoàn thiện", "Đều màu, khô hẳn"], ["Kiểm tra, dọn sạch", "Hai bên đi xem từng phòng rồi mới trả nốt tiền"]],
    [["Agree on work and price", "Work, price and end date are on paper"], ["Empty and cover the rooms", "The room is clear, the rest is covered"], ["Leaks, power, water, broken parts", "Tested, with photos before it is closed up"], ["Plaster, tiles, fitting", "Flat, firm, nothing hollow"], ["Paint and finish", "Even colour, fully dry"], ["Check and clean", "You both walk through every room, then you pay the rest"]]);
  return {
    parts: [
      { id: "look", who: "gather", file: t("cho-can-sua.csv", "what-is-broken.csv"), title: t("Chỗ nào cần sửa", "What needs work"), goal: t("Đủ 7 chỗ, chỗ nào cũng có mức gấp", "All 7 places, each marked for how urgent it is"),
        out: table(t("Đi một vòng quanh nhà", "Walk through the home"), t(["Chỗ", "Hỏng gì", "Gấp?"], ["Where", "What is wrong", "Urgent?"]), t(["Mái, trần", "Tường, chỗ ẩm", "Bếp", "Nhà tắm", "Điện", "Ống nước", "Cửa, khóa"], ["Roof, ceiling", "Walls, damp spots", "Kitchen", "Bathroom", "Power", "Pipes", "Doors, locks"]).map((name) => [name, "…", "…"]), t("Dột, chập điện, rò nước, rò gas thì làm trước. Đẹp để sau. Mỗi chỗ chụp một ảnh.", "Leaks, faulty power and gas come first, looks later. Take a photo of each.")) },
      { id: "money", who: "analyse", file: t("tien-sua.csv", "money.csv"), title: t("Tiền sửa nhà", "The money"), goal: total ? t(`4 khoản cộng lại đúng ${m(total)}`, `The 4 costs add up to ${m(total)}`) : t("4 khoản cộng lại đúng 100%", "The 4 costs add up to 100%"),
        out: table(t("Chia tiền", "Sharing it out"), t(["Khoản", "Phần", "Tiền"], ["For", "Share", "Money"]), [...names.map((_, i) => row(i)), [t("Tổng", "Total"), "100%", total ? m(total) : "…"]], t("Tỉ lệ là gợi ý để bắt đầu. Có báo giá thật thì thay vào. Đừng tiêu phần phát sinh ngay từ đầu.", "The shares are a start. Put in real quotes when you have them. Do not spend the surprises at the start.")),
        slip: [t("Phát sinh ghi 5%, cộng lại chỉ được 90%", "Surprises at 5% makes only 90%"), [names[3], "5%", total ? m(shareMoney(total, [5, 95])[0]) : "…"], row(3)] },
      { id: "steps", who: "make1", needs: ["look"], file: t("thu-tu.csv", "steps.csv"), title: t("Làm gì trước, gì sau", "What comes first"), goal: t(`6 bước, cộng lại đúng ${n(days)} ngày, sơn làm gần cuối`, `6 steps, ${k.s(days, "", "day")} in all, with paint near the end`),
        out: table(t(`${n(days)} ngày làm`, `${k.s(days, "", "day")} of work`), t(["Bước", "Xong khi", "Số ngày"], ["Step", "Done when", "Days"]), steps.map(([step, done], i) => [step, done, spans[i] ? n(spans[i]) : t("cùng ngày", "same day")]), t("Số ngày là ví dụ để xếp thứ tự. Hỏi thợ số thật. Mưa thì chống thấm và sơn chậm hơn.", "The days are an example to show the order. Ask the workers. Rain slows down paint and sealing.")) },
      { id: "worker", who: "make2", file: t("hoi-tho.md", "ask-the-worker.md"), title: t("Hỏi thợ, trả tiền", "Ask the worker, pay in steps"), goal: t("6 câu hỏi giống nhau cho mọi thợ và 3 lần trả tiền", "The same 6 questions for every worker, and 3 payments"),
        out: text(t("Hỏi ít nhất 3 nơi", "Ask at least 3"), ...t(["1. Anh chị xem tận nơi rồi báo giá từng việc được không?", "2. Giá đã gồm vật liệu, công, chở đồ bỏ chưa?", "3. Dùng vật liệu gì, tên gì?", "4. Làm mấy ngày, mấy người? Trễ thì sao?", "5. Bảo hành bao lâu, ghi vào giấy được không?", "6. Cho xem một nhà đã làm được không?", "Trả tiền làm ba lần: một phần khi bắt đầu, một phần khi xong phần thô, phần còn lại sau khi kiểm tra. Đừng trả hết trước.", "Điện, gas và tường chịu lực: chỉ để người có chuyên môn làm. Ở chung cư hoặc sửa lớn thì hỏi ban quản lý và phường trước."],
          ["1. Can you come and look, then price each job?", "2. Does that include materials, work and taking away waste?", "3. Which materials do you use?", "4. How many days and people? What if it runs late?", "5. How long is the guarantee, and can we write it down?", "6. May I see a home you have done?", "Pay in three steps: a part to start, a part when the rough work is done, the rest after the check. Never pay it all up front.", "Power, gas and walls that carry weight are for qualified people only. For big work, ask the building manager and your local council first."])) },
    ],
    assumed: [total ? t(`${m(total)} là tất cả tiền sửa nhà`, `${m(total)} is all you have for this`) : t("Chưa có mức chi nên chỉ chia theo phần trăm", "No budget given, so this is in per cent"), t(`Làm trong khoảng ${n(days)} ngày`, `About ${k.s(days, "", "day")} of work`)],
    summary: p(t("Sửa chỗ dột, điện và nước trước, sơn sau cùng.", "Fix leaks, power and water first, paint last."), total ? t(`Trong ${m(total)}, giữ lại ${m(money[3])} cho phát sinh.`, `Out of ${m(total)}, keep ${m(money[3])} for surprises.`) : t("Giữ lại 15% tiền cho phát sinh.", "Keep 15% of the money for surprises."), t("Hỏi ít nhất 3 thợ cùng 6 câu rồi mới chọn.", "Ask at least 3 workers the same 6 questions, then choose.")),
    todo: [t("Đi một vòng, điền chỗ hỏng và mức gấp.", "Walk through and fill in what is broken."), t("Ngửi thấy mùi gas thì ra ngoài và gọi thợ ngay. Tường nứt lớn thì gọi người có chuyên môn tới xem.", "Smell gas? Get out and call for help. For big cracks, have an expert look.")],
  };
}

function tet(k: Kit): Built {
  const { f, t, n, m, p } = k;
  const people = f.people ?? 8;
  const total = purse(f, people);
  const weights = [80, 5, 5, 10];
  const money = total ? shareMoney(total, weights) : [];
  const names = t(["Quà", "Túi, thiệp", "Gửi quà, đi lại", "Người chưa nghĩ tới"], ["Gifts", "Bags and cards", "Sending and travel", "Somebody you forgot"]);
  const row = (i: number) => [names[i], `${weights[i]}%`, total ? m(money[i]) : "…"];
  const shown = Math.min(people, 25);
  const each = total ? Math.floor((money[0] / people) * (total % 1 || money[0] / people < 100 ? 100 : 1)) / (total % 1 || money[0] / people < 100 ? 100 : 1) : 0;
  return {
    parts: [
      { id: "who", who: "gather", file: t("tang-ai.csv", "who.csv"), title: t("Tặng những ai", "Who gets a gift"), goal: t(`Đủ chỗ cho ${n(people)} người, ai cũng có ô ghi kiêng gì`, `Room for ${n(people)}, each with a box for what to avoid`),
        out: table(t(`${n(people)} phần quà`, `${n(people)} ${people === 1 ? "gift" : "gifts"}`), t(["#", "Tặng ai", "Họ thích, họ kiêng", "Quà"], ["#", "For", "Likes, avoids", "Gift"]), [...Array.from({ length: shown }, (_, i) => [String(i + 1), "…", "…", "…"]), ...(people > shown ? [[`${shown + 1}–${n(people)}`, t("chép thêm dòng", "copy the row"), "", ""]] : [])]) },
      { id: "money", who: "analyse", file: t("tien-qua.csv", "money.csv"), title: t("Tiền quà", "The money"), goal: total ? t(`4 khoản cộng lại đúng ${m(total)}`, `The 4 costs add up to ${m(total)}`) : t("4 khoản cộng lại đúng 100%", "The 4 costs add up to 100%"),
        out: table(t("Chia tiền", "Sharing it out"), t(["Khoản", "Phần", "Tiền"], ["For", "Share", "Money"]), [...names.map((_, i) => row(i)), [t("Tổng", "Total"), "100%", total ? m(total) : "…"]], total ? t(`Tính đều thì mỗi phần quà khoảng ${m(each)}. Người thân hơn thì nhiều hơn, miễn tổng không đổi.`, `Shared evenly that is about ${m(each)} a gift. Give more to some if you like, as long as the total stays.`) : t("Ghi số tiền rồi nhân theo từng phần.", "Add your amount and work out each share.")),
        slip: [t("Tiền gửi quà ghi 15%, cộng lại thành 110%", "Sending at 15% makes 110% in all"), [names[2], "15%", total ? m(round(money[2] * 3)) : "…"], row(2)] },
      { id: "ideas", who: "make1", needs: ["who"], file: t("goi-y.csv", "ideas.csv"), title: t("Gợi ý quà", "Gift ideas"), goal: t("7 nhóm người, nhóm nào cũng có 2 gợi ý và một điều cần hỏi trước", "7 kinds of people, each with 2 ideas and one thing to ask first"),
        out: table(t("Hợp người nhận", "To suit the person"), t(["Tặng ai", "Gợi ý", "Hỏi trước"], ["For", "Ideas", "Ask first"]), t([
          ["Cha mẹ", "Đồ mặc ấm, đi ăn cùng cả nhà", "Đang thiếu gì?"], ["Ông bà", "Trà, khăn hoặc chăn mềm", "Bác sĩ dặn kiêng gì?"], ["Họ hàng", "Giỏ trái cây, hạt dinh dưỡng", "Nhà có ai dị ứng hạt?"], ["Thầy cô", "Sách, thiệp viết tay", "Trường có quy định gì?"], ["Đồng nghiệp, đối tác", "Trà, bánh đóng hộp", "Công ty cho nhận quà không?"], ["Hàng xóm", "Bánh tự làm, chậu cây nhỏ", "Có thú nuôi, trẻ nhỏ không?"], ["Trẻ nhỏ", "Bao lì xì, sách tranh", "Bé mấy tuổi?"],
        ], [
          ["Parents", "Something warm, a meal together", "What do they need?"], ["Grandparents", "Tea, a scarf or a soft blanket", "Has the doctor ruled anything out?"], ["Relatives", "Fruit basket, nuts", "Is anyone allergic to nuts?"], ["Teachers", "A book, a handwritten card", "Does the school have rules?"], ["Colleagues, partners", "Tea, a box of biscuits", "May they accept gifts?"], ["Neighbours", "Home baking, a small plant", "Pets or small children?"], ["Children", "A red envelope, a picture book", "How old are they?"],
        ])) },
      { id: "when", who: "make2", file: t("lich-mua-qua.csv", "timeline.csv"), title: t("Lịch mua và tặng", "When to buy and give"), goal: t("6 mốc từ 5 tuần trước Tết, mua xong trước 1 tuần", "6 moments from 5 weeks before, all bought with 1 week to go"),
        out: table(t("Mua sớm cho đỡ chen", "Early, so you miss the crowds"), t(["Khi nào", "Làm gì", "Xong?"], ["When", "What to do", "Done?"]), t([
          ["Trước Tết 5 tuần", "Chốt danh sách và số tiền"], ["Trước Tết 4 tuần", "Hỏi khéo từng người, xem giá 2 nơi"], ["Trước Tết 3 tuần", "Mua đồ để được lâu, gửi quà đi xa"], ["Trước Tết 2 tuần", "Viết thiệp, gói quà"], ["Trước Tết 1 tuần", "Mua trái cây, bánh. Xem hạn dùng"], ["Mấy ngày trước Tết", "Đi tặng. Nhắn trước một tiếng"],
        ], [
          ["5 weeks before Tet", "Settle the list and the money"], ["4 weeks before", "Find out what people like, compare 2 shops"], ["3 weeks before", "Buy what keeps, post what goes far"], ["2 weeks before", "Write the cards, wrap the gifts"], ["1 week before", "Buy fruit and cakes. Check the dates"], ["The last few days", "Bring them round. Send a message first"],
        ]).map((line) => [...line, "…"])) },
    ],
    assumed: [f.people ? "" : t("Chưa rõ mấy người nên tính 8 phần quà", "You did not say how many, so this is for 8 gifts"), total && f.money!.each ? t(`${m(f.money!.value)} mỗi người đã gồm cả quà, túi, tiền gửi và phần dự phòng`, `${m(f.money!.value)} each covers the gift, the bag, sending and a little to spare`) : total ? t(`${m(total)} là tiền cho tất cả`, `${m(total)} is for everything`) : t("Chưa có mức chi nên chỉ chia theo phần trăm", "No budget given, so this is in per cent")],
    summary: p(total ? t(`${n(people)} phần quà trong ${m(total)}, tính đều mỗi phần khoảng ${m(each)}.`, `${n(people)} ${people === 1 ? "gift" : "gifts"} within ${m(total)}, about ${m(each)} each.`) : t(`${n(people)} phần quà. Để 80% tiền cho quà, 10% cho người chưa nghĩ tới.`, `${n(people)} ${people === 1 ? "gift" : "gifts"}. Keep 80% for the gifts and 10% for somebody you forgot.`), t("Chốt danh sách trước Tết 5 tuần, gửi quà đi xa trước 3 tuần.", "Settle the list 5 weeks before, and post what goes far 3 weeks before.")),
    todo: [t("Điền tên từng người và điều họ kiêng.", "Fill in the names and what to avoid."), t("Xem giá thật ở 2 nơi. Bảng này không lấy giá ở chợ nào cả.", "Look up real prices in 2 shops. None are taken from anywhere here.")],
  };
}
export const HOME = { menu, health, debt, rent, repair, tet };
