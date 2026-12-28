import { after, before, short } from "./facts";
import { share, shareMoney, table, text, type Built, type Kit, type Piece } from "./kit";

const SOMEBODY = /^(tap|luyen|a|an|the|my|em|minh|toi|ban|me|us|you|myself|it|one|them|thang|tuan|ngay|nam|month|week|year|\d.*|gia dinh|khach|everyone|kids|xong|moi|nay|free|sale|ca|nguoi moi.*|beginners?|class|lop.*|sep|school|work|homework|college|university|cong viec|truong|job|(?:next |this )?(?:week|month).*|now|today)$/;

function shop(k: Kit): Built {
  const { vi, t, n, m, p, at, date, time } = k;
  const f = before(k.f, / (?:gan|canh|doi dien|near|close to|next to) /);
  const hit = /\b(?:quan(?: an\b)?|tiem|cua hang|cua hieu|sap|gian hang|xe day|nha hang)\b/.exec(f.text);
  const name = (vi && hit ? f.raw.slice(hit.index, hit.index + hit[0].length + after({ ...f, raw: f.raw.slice(hit.index), text: f.text.slice(hit.index) }, new RegExp(`^${hit[0]}`), undefined, 4).length + 1).trim().replace(/ (?:ngày|ngay|hôm|thứ)$/i, "") : "")
    || /\b((?:\w+ )?(?:coffee shop|food truck|cafe|bakery|restaurant|salon|boutique|shop|store|stall|business))\b/.exec(f.text)?.[1].replace(/^(?:a|an|my|our|the|new|open|start|small|little|own|opening|starting|run|set|up) /, "") || t("quán", "shop");
  const label = short(name, 26);
  const total = f.money?.value ?? 0;
  const money = total ? shareMoney(total, [30, 25, 15, 10, 20]).map((one) => m(one)) : ["…", "…", "…", "…", "…"];
  // Round example numbers, so that anyone can follow the sum.
  const [rent, price, cost, open] = vi ? [15e6, 30e3, 10e3, 25] : [3000, 6, 2, 25];
  const c = (value: number) => m(value, vi ? "đ" : "$");
  const month = Math.ceil(rent / (price - cost));
  const day = Math.ceil(month / open);
  const wrongDay = Math.ceil(Math.ceil(rent / price) / open);
  const right = t(["Bán mỗi ngày để hòa vốn", `${n(month)} ÷ ${open} ngày = ${day} món`, "…"], ["Sales a day to break even", `${n(month)} ÷ ${open} days = ${day}`, "…"]);
  const parts: Piece[] = [
    { id: "costs", who: "gather", file: t("von.csv", "money.csv"), title: t("Tiền cần để mở", "Money to open"), goal: total ? t(`5 khoản cộng lại đúng ${m(total)}, khoản nào cũng biết hỏi ai`, `5 amounts that add up to ${m(total)}, each with someone to ask`) : t("5 khoản, khoản nào cũng biết hỏi giá ở đâu", "5 costs, each with someone to ask"),
      out: table(t("Tiền trước ngày mở cửa", "Money before opening day"), t(["Khoản", "Hỏi giá ở đâu", total ? "Tối đa" : "Giá thật"], ["For", "Who to ask", total ? "At most" : "Real price"]), [
        ...t(["Cọc và thuê chỗ", "Sửa sang, bàn ghế, bảng hiệu", "Dụng cụ, máy móc", "Hàng nhập lần đầu", "Để dành 2, 3 tháng đầu"], ["Deposit and rent", "Fitting out, sign", "Equipment", "First stock", "Kept for the first months"]).map((one, i) => [one, t(["3 chủ mặt bằng", "2 thợ, xin giá bằng giấy", "Đồ mới và đồ thanh lý", "2 nơi bán sỉ", "Không đụng tới"], ["3 landlords", "2 builders, in writing", "New and second-hand", "2 suppliers", "Do not touch"])[i], money[i]]),
        [t("Tổng", "Total"), "", total ? m(total) : "…"],
      ], total ? t("Mức chia là gợi ý. Giá thật cao hơn thì bớt ở khoản khác, đừng bớt khoản để dành.", "The split is a suggestion. If one costs more, cut another, not the reserve.") : t("Xin giá bằng tin nhắn hoặc giấy, đừng chỉ nghe nói.", "Get every price in writing.")) },
    { id: "even", who: "analyse", needs: ["costs"], file: t("hoa-von.csv", "break-even.csv"), title: t("Bán bao nhiêu thì hòa vốn", "How much to sell"), goal: t("Số món mỗi ngày tính từ tiền lãi, không phải từ giá bán", "Sales a day come from the profit on each one, not from its price"),
      out: table(t("Hòa vốn (số ví dụ)", "Break-even (example numbers)"), t(["Tính gì", "Ví dụ", "Của bạn"], ["What", "Example", "Yours"]), [
        [t("Chi cố định mỗi tháng", "Fixed costs a month"), c(rent), "…"], [t("Giá bán một món", "Price of one item"), c(price), "…"], [t("Nguyên liệu một món", "Cost of one item"), c(cost), "…"], [t("Lãi một món", "Left from one item"), c(price - cost), "…"], [t("Bán mỗi tháng để hòa vốn", "Sales a month to break even"), `${c(rent)} ÷ ${c(price - cost)} = ${n(month)}`, "…"], right,
      ], t("Số trong cột Ví dụ đặt ra cho dễ tính, không phải giá thị trường. Thay bằng số thật từ von.csv.", "The example column is made up to show the sum. These are not market prices. Use your own from money.csv.")),
      slip: [t(`Chưa trừ nguyên liệu: phải bán ${day}, không phải ${wrongDay}`, `Forgot the cost of the item: ${day} a day, not ${wrongDay}`), t([right[0], `${n(Math.ceil(rent / price))} ÷ ${open} ngày = ${wrongDay} món`, "…"], [right[0], `${n(Math.ceil(rent / price))} ÷ ${open} days = ${wrongDay}`, "…"]), right] },
    { id: "papers", who: "make2", file: t("giay-to.csv", "permits.csv"), title: t("Giấy tờ phải hỏi", "Permits to ask about"), goal: t("6 câu, mỗi câu có nơi hỏi và ô ghi câu trả lời kèm ngày", "6 questions, each with who to ask and room for a dated answer"),
      out: table(t("Hỏi trước khi ký thuê chỗ", "Ask before you sign the lease"), t(["Câu hỏi", "Hỏi ở đâu", "Trả lời, ngày hỏi"], ["Question", "Who to ask", "Answer, date"]), t([
        ["Bán món này cần đăng ký những gì?", "Nơi đăng ký kinh doanh ở địa phương", "…"], ["Có cần giấy về vệ sinh, an toàn không?", "Nơi đăng ký kinh doanh", "…"], ["Thuế tính và nộp thế nào?", "Cơ quan thuế", "…"], ["Chỗ này có được phép buôn bán không?", "Chủ nhà, phường xã", "…"], ["Bảng hiệu, bàn ngoài vỉa hè thì sao?", "Phường xã", "…"], ["Cần phòng cháy ra sao?", "Phường xã", "…"],
      ], [
        ["What do I have to register to sell this?", "Town or city business office", "…"], ["Do I need a health or safety check?", "The same office", "…"], ["How and when do I pay tax?", "Tax office or an accountant", "…"], ["May this place be used as a shop?", "Landlord, planning office", "…"], ["What about a sign, or tables outside?", "Town or city office", "…"], ["What insurance do I need?", "2 insurers", "…"],
      ]), t("Quy định mỗi nơi mỗi khác và hay đổi, nên ở đây chỉ có câu hỏi, không có câu trả lời.", "Rules differ from place to place, so these are questions, not answers.")) },
    { id: "poster", who: "make1", file: "poster.svg", title: t("Tấm bảng khai trương", "Opening poster"), goal: t("Có đủ ngày, giờ, địa chỉ và một món để nhớ", "Has the day, the time, the address and one thing to remember"),
      out: { type: "poster", headline: t("Khai trương", "Now open"), lines: [label, `${date}, ${time}`, t("… ghi địa chỉ", "… add the address"), t("Món phải thử: …", "Come for the …")], picture: /banh|bakery/.test(f.text) ? "bun" : /ca phe|cafe|coffee|tra/.test(f.text) ? "cup" : "house", background: "#f2b33d" } },
    { id: "weeks", who: "make2", file: t("bon-tuan.csv", "four-weeks.csv"), title: t("Bốn tuần trước ngày mở", "Four weeks to opening"), goal: t("6 mốc, có một buổi bán thử trước ngày mở", "6 steps, with a trial day before the opening"),
      out: table(t(`Ngày mở: ${date}`, `Opening day: ${date}`), t(["Khi nào", "Việc", "Xong khi"], ["When", "What", "Done when"]), t([
        [at("Trước 4 tuần", -28), "Hỏi giấy tờ, chốt chỗ", "Có câu trả lời đủ 6 câu"], [at("Trước 3 tuần", -21), "Chốt 5 đến 8 món, tính giá vốn", "Món nào cũng biết lãi bao nhiêu"], [at("Trước 2 tuần", -14), "Sửa sang, đặt hàng", "Có ngày giao bằng tin nhắn"], [at("Trước 1 tuần", -7), "Bán thử cho 10 người quen", "Ghi được 3 điều phải sửa"], [at("Trước 1 ngày", -1), "Dán bảng, đổi tiền lẻ", "Người lạ đọc được giờ mở"], [at("Sau 1 tuần", 7), "Xem món nào bán được", "Bỏ 1 món, giữ 1 món"],
      ], [
        [at("4 weeks before", -28), "Ask about permits, settle the place", "All 6 questions answered"], [at("3 weeks before", -21), "Settle 5 to 8 items and their cost", "You know the profit on each"], [at("2 weeks before", -14), "Fit out, order stock", "Delivery dates in writing"], [at("1 week before", -7), "Trial day with 10 friends", "3 things to fix are written down"], [at("1 day before", -1), "Put up the poster, get change", "A stranger can read the hours"], [at("1 week after", 7), "See what sells", "Drop 1 item, keep 1"],
      ])) },
  ];
  return {
    parts,
    assumed: [total ? t(`${m(total)} là toàn bộ vốn`, `${m(total)} is all the money there is`) : t("Chưa có số vốn nên cột tiền để trống", "No budget given, so the money column is empty"), t(`Mở cửa ${open} ngày mỗi tháng`, `Open ${open} days a month`)],
    summary: p(t("Đừng ký thuê chỗ trước khi có hai thứ: câu trả lời về giấy tờ, và con số phải bán mỗi ngày.", "Do not sign a lease before you have two things: answers about permits, and the number you must sell each day."), total ? t(`Trong ${m(total)}, giữ lại ${money[4]} cho mấy tháng đầu. Mới mở thường chưa đủ khách ngay.`, `Out of ${m(total)}, keep ${money[4]} for the first months. Customers take time.`) : t("Để riêng một khoản cho mấy tháng đầu. Mới mở thường chưa đủ khách ngay.", "Keep some money for the first months. Customers take time.")),
    todo: [t("Thay số ví dụ trong hoa-von.csv bằng số thật.", "Replace the example numbers in break-even.csv."), t("Giấy tờ và thuế: hỏi đúng cơ quan ở chỗ bạn.", "Permits and tax: ask the office where you live."), f.date ? t("Ghi địa chỉ vào poster.", "Add the address to the poster.") : t("Ghi ngày mở và địa chỉ vào poster.", "Add the opening day and the address to the poster.")],
  };
}

function study(k: Kit): Built {
  const { f, vi, t, n, s, p } = k;
  // Counted from today when they only gave the day of the exam.
  const until = f.day && !f.weeks && !f.days ? Math.ceil((f.day.getTime() - Date.now()) / 864e5) : 0;
  const left = Math.ceil(until / 7);
  /** Under four weeks every day counts, so they are not rounded to weeks. */
  const span = f.weeks ? 0 : f.days ?? until;
  const days = span > 0 && span < 28 && span % 7 ? span : 0;
  const weeks = Math.min(f.weeks ?? (left > 0 ? left : f.days ? Math.max(1, Math.round(f.days / 7)) : 8), 52);
  const hours = f.hours ?? 1;
  const minutes = Math.round(hours * 60);
  const known = /\b(ielts|toeic|toefl|hsk ?\d?|jlpt(?: n\d)?)\b/.exec(f.text)?.[0];
  const subject = known ? known.toUpperCase() : (vi ? /(?:học|thi) (tiếng \p{L}+)/iu.exec(f.raw)?.[1] : "") || (vi && /\b(?:lai xe|bang lai)\b/.test(f.text) ? "lái xe" : "") || after(f, /\b(?:luyen thi|on thi|on tap|thi|hoc|learn(?:ing)?(?: to)?|study(?:ing)?(?: plan)? for|exam in|pass|speak)\b/, SOMEBODY) || t("môn này", "this subject");
  const topic = short(subject[0].toUpperCase() + subject.slice(1), 30);
  const topicIn = known ? topic : short(/^driving test/i.test(subject) ? `the ${subject}` : subject, 30);
  const driving = /\b(?:lai xe|bang lai|driv(?:e|ing))\b/.test(f.text);
  const language = !!known || /tieng (?!on)|english|spanish|french|german|japanese|chinese|mandarin|korean|italian|portuguese|vietnamese|ngoai ngu/.test(f.text);
  const time = (value: number) => n(Math.round((value / 60) * 10) / 10);
  /** 5 days of 7, and nobody rests in the last few days. */
  const sessions = !days ? weeks * 5 : days < 7 ? Math.min(days, 5) : Math.round((days * 5) / 7);
  const total = sessions * minutes;
  const off = !days ? weeks * 7 : days > sessions ? days : days + 2;
  const wrong = off * minutes;
  const slices = share(total, [50, 30, 20], 6);
  const daily = share(minutes, [15, 40, 35, 10], minutes >= 40 ? 5 : 1);
  const phases = weeks < 4 ? [weeks] : [Math.ceil(weeks * 0.4), Math.max(1, weeks - Math.ceil(weeks * 0.4) - Math.max(1, Math.round(weeks * 0.25))), Math.max(1, Math.round(weeks * 0.25))];
  const focus = t([["Nền tảng, phần yếu nhất", "Làm đúng 7/10 bài dễ"], ["Dạng bài hay gặp, bấm giờ", "Làm kịp giờ, đúng 7/10"], ["Đề đầy đủ, sửa lỗi cũ", "Mỗi tuần 1 đề trọn vẹn"]], [["Basics, weakest part first", "7 of 10 easy tasks right"], ["Usual tasks, against the clock", "In time, 7 of 10 right"], ["Full papers, old mistakes", "1 full paper each week"]]);
  const week = (i: number) => focus[phases.length === 1 ? Math.min(2, Math.floor((i * 3) / weeks)) : i < phases[0] ? 0 : i < phases[0] + phases[1] ? 1 : 2];
  // Weeks with the same work go on one line when there are many of them.
  const lines: string[][] = [];
  for (let i = 0, from = 0; i < weeks; i++) if (weeks <= 8 || i + 1 === weeks || week(i + 1) !== week(i)) { const first = weeks <= 8 ? i : from; lines.push([first === i ? String(i + 1) : `${first + 1}–${i + 1}`, ...week(i), "…"]); from = i + 1; }
  if (days) {
    let from = 1;
    lines.splice(0, lines.length, ...share(days, [40, 35, 25]).flatMap((count, i) => { if (!count) return []; const first = from; from += count; return [[count > 1 ? `${first}–${from - 1}` : String(first), focus[i][0], i === 2 ? t("Làm trọn 1 đề, kịp giờ", "1 full paper, in time") : focus[i][1], "…"]]; }));
  }
  const sessionsOf = t(`${sessions} buổi`, s(sessions, "", "session"));
  const right = [t("Tổng", "Total"), days ? `${sessions} × ${n(hours)}` : `${weeks} × 5 × ${n(hours)}`, time(total)];
  const parts: Piece[] = [
    { id: "level", who: "gather", file: t("suc-hien-tai.csv", "level.csv"), title: t("Đang ở mức nào", "Where you are now"), goal: t("Phần nào cũng có điểm bây giờ và điểm cần, lấy từ một bài thử", "Every part has a mark now and a mark needed, from one test paper"),
      out: table(t(`${topic}: đo trước khi học`, `${topic}: measure first`), t(["Phần", "Bây giờ", "Cần đạt", "Hay sai ở"], ["Part", "Now", "Needed", "Usual mistake"]), [...(language ? t(["Nghe", "Nói", "Đọc", "Viết", "Từ vựng"], ["Listening", "Speaking", "Reading", "Writing", "Words"]) : driving ? t(["Luật và biển báo", "Khởi hành, dừng, lùi", "Đỗ xe", "Đi trong phố", "Tình huống bất ngờ"], ["Rules and signs", "Starting, stopping, reversing", "Parking", "Driving in town", "Sudden trouble on the road"]) : t(["Chương 1: …", "Chương 2: …", "Chương 3: …", "Chương 4: …", "Chương 5: …"], ["Topic 1: …", "Topic 2: …", "Topic 3: …", "Topic 4: …", "Topic 5: …"])).map((one) => [one, "…", "…", "…"])],
        t("Làm một đề thử, có bấm giờ, trong ngày đầu tiên. Đừng bỏ qua dù điểm thấp.", "Do one test paper against the clock on day one, even if the mark is low.")) },
    { id: "hours", who: "analyse", needs: ["level"], file: t("gio-hoc.csv", "hours.csv"), title: t("Có bao nhiêu giờ, chia vào đâu", "Hours, and where they go"), goal: days ? t(`Các dòng cộng lại đúng ${sessionsOf} × ${n(hours)} giờ`, `The lines add up to ${sessionsOf} × ${n(hours)} h`) : t(`Các dòng cộng lại đúng ${weeks} tuần × 5 ngày × ${n(hours)} giờ`, `The lines add up to ${s(weeks, "", "week")} × 5 days × ${n(hours)} h`),
      out: table(days ? t(`${days} ngày, học ${sessionsOf}, mỗi buổi ${n(hours)} giờ`, `${s(days, "", "day")}, ${sessionsOf} of ${n(hours)} h`) : t(`${s(weeks, "tuần", "week")}, mỗi ngày ${n(hours)} giờ`, `${s(weeks, "", "week")}, ${n(hours)} h a day`), t(["Dành cho", "Vì sao", "Giờ"], ["For", "Why", "Hours"]), [[t("Phần yếu nhất", "Weakest part"), t("Lên điểm nhanh nhất", "Gains the most"), time(slices[0])], [t("Làm bài, bấm giờ", "Practice, timed"), t("Quen dạng, kịp giờ", "Speed and habit"), time(slices[1])], [t("Ôn lại lỗi cũ", "Old mistakes"), t("Khỏi sai lần nữa", "Not twice"), time(slices[2])], right],
        t("“Phần yếu nhất” là dòng thấp nhất trong suc-hien-tai.csv.", "“Weakest part” is the lowest line in level.csv.")),
      slip: [days ? t(`Chỉ có ${sessionsOf}, không phải ${off}: ${time(total)} giờ`, `There ${sessions === 1 ? "is" : "are"} ${sessionsOf}, not ${off}: that is ${time(total)} hours`) : t(`Tuần học 5 ngày, không phải 7: ${time(total)} giờ`, `5 days a week, not 7: that is ${time(total)} hours`), [right[0], days ? `${off} × ${n(hours)}` : `${weeks} × 7 × ${n(hours)}`, time(wrong)], right] },
    { id: "weeks", who: "make1", file: t("lich-tuan.csv", "weeks.csv"), title: days ? t("Lịch từng chặng", "Step by step") : t("Lịch từng tuần", "Week by week"), goal: days ? t(`Đủ ${days} ngày, chặng nào cũng có cách biết là đã đạt`, `All ${days} days, each step with a way to know you made it`) : t(`Đủ ${weeks} tuần, tuần nào cũng có cách biết là đã đạt`, `${weeks === 1 ? "The week has" : `All ${weeks} weeks, each with`} a way to know you made it`),
      out: table(days ? t(`${days} ngày${f.date ? `, tới ${f.date}` : ""}`, `${s(days, "", "day")}${f.date ? `, until ${f.date}` : ""}`) : t(`${s(weeks, "tuần", "week")}${f.date ? `, tới ${f.date}` : ""}`, `${s(weeks, "", "week")}${f.date ? `, until ${f.date}` : ""}`), t([days ? "Ngày" : "Tuần", "Học gì", "Đạt khi", "Xong?"], [days ? "Day" : "Week", "What", "Good when", "Done?"]), lines, days ? t("Lỡ một buổi thì bỏ qua, học tiếp hôm sau, đừng dồn.", "Missed a session? Go on the next day instead of catching up.") : t("Lỡ một ngày thì bỏ qua, học tiếp hôm sau. Lỡ cả tuần thì bớt bài, đừng dồn.", "Missed a day? Go on tomorrow. Missed a week? Cut something instead of catching up.")) },
    { id: "session", who: "make2", file: t("mot-buoi.csv", "one-session.csv"), title: t("Một buổi học", "One session"), goal: t(`Bốn việc cộng lại đúng ${minutes} phút`, `Four steps that add up to ${minutes} minutes`),
      out: table(t(`${minutes} phút mỗi ngày`, `${minutes} minutes a day`), t(["Việc", "Cách làm", "Phút"], ["Step", "How", "Minutes"]), [...t([["Nhớ lại", "Gấp sách, viết ra điều học hôm qua"], ["Học mới", "Một phần nhỏ, tự nói lại bằng lời mình"], ["Làm bài", "Có bấm giờ, không xem đáp án"], ["Ghi lỗi", "1 dòng: sai gì, vì sao"]], [["Remember", "Book closed, write down yesterday’s work"], ["Learn", "One small thing, then say it in your own words"], ["Practise", "Against the clock, no answers"], ["Write down", "One line: what went wrong and why"]]).map(([a, b], i) => [a, b, String(daily[i])]), [t("Tổng", "Total"), "", String(minutes)]],
        t("Điện thoại để phòng khác. Bận quá thì làm riêng bước đầu, còn hơn nghỉ hẳn.", "Phone in another room. On a bad day do only the first step.")) },
  ];
  return {
    parts,
    assumed: [left > 0 ? t(`Từ hôm nay tới ${f.date} còn ${days ? `${days} ngày` : `${weeks} tuần`}`, `${days ? s(days, "", "day") : s(weeks, "", "week")} from today until ${f.date}`) : f.weeks || f.days ? "" : t("Chưa có thời hạn nên tính thử 8 tuần", "No date given, so this counts with 8 weeks"), !days && !f.weeks && f.days && f.days % 7 ? t(`${n(f.days)} ngày tính tròn là ${weeks} tuần`, `${s(f.days, "", "day")} ${f.days === 1 ? "is" : "are"} counted as ${s(weeks, "", "week")}`) : "", f.hours ? "" : t("Mỗi ngày học 1 giờ", "One hour a day"), days ? days > sessions ? t(`Trong ${days} ngày thì học ${sessions}, nghỉ ${days - sessions}`, `${sessions} days of study and ${days - sessions} off`) : t("Ngày nào cũng học, vì thời gian ngắn", "Study every day, because time is short") : t("Mỗi tuần học 5 ngày, nghỉ 2 ngày", "5 days a week, 2 days off")],
    summary: p(t(`Bạn có ${time(total)} giờ để học ${topicIn}. Một nửa dành cho phần yếu nhất, nên việc đầu tiên là làm một đề thử để biết phần nào yếu.`, `You have ${time(total)} hours for ${topicIn}. Half of them go to your weakest part, so start with a test paper to find it.`), t(`Mỗi buổi ${minutes} phút, lúc nào cũng bắt đầu bằng nhớ lại bài hôm qua.`, `Each session is ${minutes} minutes and starts with remembering yesterday’s work.`)),
    todo: [t("Làm đề thử rồi điền suc-hien-tai.csv.", "Do the test paper and fill in level.csv."), t(language || known || driving ? "Cấu trúc đề và ngày thi: xem ở trang chính thức của kỳ thi." : "Thay “Chương 1, 2…” bằng tên bài của bạn.", language || known || driving ? "Exam format and dates: check the official site." : "Replace “Topic 1, 2…” with your own.")],
  };
}

function cv(k: Kit): Built {
  const { f, vi, t, p } = k;
  const role = short((vi ? "" : /\b(?:find|get|land|for|want|need) (?:a |an |my |the )?(?:new |first )?((?!(?:a|an|my|the|new|good|better|job|great|part|full)\b)\w+(?: (?!job|position)\w+){0,2}) (?:job|position|internship)\b/.exec(f.text)?.[1] ?? "") || after(before(f, / (?:tuan|thang|ngay|hom|sang|chieu) (?:sau|toi|nay|mai|\d)|, | next | this (?:week|month)/), /\b(?:vi tri|nghe|xin viec(?: lam)?|tim viec(?: lam)?|ung tuyen(?: vao)?|cv(?: cho| for| as)?|lam|apply for|job as|resume for|interview for|position of|as)\b/, /^(cv|viec|xin|tim|ung tuyen|don|the|gi|cho|moi|resume|job|position|interview|a|new|dep|chuyen nghiep|thu|sinh vien.*|nguoi.*|lam.*|online)\b/, 4), 40);
  const job = role || t("… vị trí", "… position");
  const subject = t(`Tiêu đề: Ứng tuyển ${job} – … họ tên`, `Subject: ${job} – … your name`);
  const parts: Piece[] = [
    { id: "advert", who: "gather", file: t("tin-tuyen.csv", "advert.csv"), title: t("Tin tuyển đòi gì, bạn có gì", "What they want, what you have"), goal: t("6 yêu cầu chép đúng chữ trong tin, mỗi cái có một bằng chứng của bạn", "6 demands in their own words, each with proof from you"),
      out: table(t("Mở tin tuyển ra và điền", "Open the job advert and fill this in"), t(["Họ cần (chép đúng chữ)", "Bằng chứng của bạn", "Đưa vào CV?"], ["They want (their words)", "Your proof", "In the CV?"]), t(["Công việc chính: …", "Kỹ năng bắt buộc: …", "Phần mềm, công cụ: …", "Số năm hoặc loại kinh nghiệm: …", "Bằng cấp, ngoại ngữ: …", "Tính cách họ nhắc tới: …"], ["Main task: …", "Must-have skill: …", "Software, tools: …", "Kind of experience: …", "Degree, languages: …", "The person they describe: …"]).map((one) => [one, "…", "…"]),
        t("Thiếu một, hai yêu cầu vẫn nộp được. Đừng ghi thứ mình không làm được.", "Missing one or two is fine. Do not claim what you cannot do.")) },
    { id: "cv", who: "make1", needs: ["advert"], file: t("cv.md", "cv.md"), title: t("Khung CV một trang", "One-page CV"), goal: t("Vừa một trang, việc nào cũng có một con số", "Fits one page, every job has a number in it"),
      out: text(t("CV một trang", "One-page CV"), t("… HỌ TÊN · … điện thoại · … email · … nơi ở", "… YOUR NAME · … phone · … email · … town"), t(`Mở đầu: “… năm làm … . Từng … (việc đáng kể nhất, có số). Muốn làm ${job} vì … .”`, `Opening: “… years in … . I … (your best result, with a number). I want to work as ${job} because … .”`),
        t("Kinh nghiệm (mới nhất trước): … chức danh, … nơi làm, từ … đến …", "Experience (latest first): … title, … place, from … to …"), t("• Phụ trách … cho … người/khách mỗi tuần. (Ví dụ cách viết: đừng ghi “trả lời khách”, hãy ghi “trả lời khoảng 40 tin nhắn mỗi ngày, hẹn lịch ngay trong ngày”.)", "• Looked after … for … people a week. (Example of the style: not “answered customers” but “answered about 40 messages a day and booked them in the same day”.)"), t("• Đổi cách làm … , nhờ vậy … giảm từ … xuống … .", "• Changed how we … , which cut … from … to … ."), t("• Tự làm … bằng … , xong trong … ngày.", "• Built … with … in … days."),
        t("Kỹ năng: 5 thứ, dùng đúng chữ trong tin tuyển.", "Skills: 5, in the words of the advert."), t("Học vấn: … trường, … ngành, năm … . Mới ra trường thì đưa phần này và đồ án lên trên.", "Education: … school, … subject, … year. Just graduated? Move this and your projects to the top.")) },
    { id: "mail", who: "make2", file: t("thu-xin-viec.txt", "cover-letter.txt"), title: t("Email gửi kèm CV", "Email to go with it"), goal: t(`Tiêu đề ghi đúng vị trí ${job}, cả thư dưới 120 chữ`, `The subject names the right job (${job}), under 120 words`),
      out: text(t("Email gửi kèm CV", "Email with the CV"), subject, t("Chào anh/chị … ,", "Dear … ,"), t(`Tôi thấy tin tuyển ${job} trên … ngày … và muốn ứng tuyển.`, `I saw your advert for ${job} on … and would like to apply.`), t("Tin có nhắc cần người … . Ở … , tôi đã … và kết quả là … .", "You are looking for someone who … . At … , I … , and the result was … ."), t("Tôi gửi kèm CV. Tôi có thể trao đổi vào … hoặc … trong tuần này, qua số … .", "My CV is attached. I am free to talk on … or … this week, at … ."), t("Cảm ơn anh/chị đã đọc,", "Thank you for reading,"), t("… họ tên", "… your name")),
      slip: [t("Tiêu đề còn vị trí của lá thư gửi chỗ trước", "The subject still names the job from an older letter"), t("Tiêu đề: Ứng tuyển … (vị trí ở thư cũ) – … họ tên", "Subject: … (job from an older letter) – … your name"), subject] },
    { id: "talk", who: "analyse", needs: ["advert"], file: t("phong-van.csv", "interview.csv"), title: t("Chuẩn bị phỏng vấn", "Get ready for the interview"), goal: t("6 câu hỏi, câu nào cũng có một chuyện thật của bạn", "6 questions, each with a true story of yours"),
      out: table(t("Sáu câu hay gặp", "Six usual questions"), t(["Họ hỏi", "Trả lời theo khung", "Chuyện của bạn"], ["They ask", "How to answer", "Your story"]), t([
        ["Giới thiệu về bạn?", "Đang làm gì, giỏi nhất gì, vì sao tới đây", "…"], ["Vì sao chọn chỗ này?", "Một điều thật bạn thích ở họ", "…"], ["Kể một lần gặp khó?", "Chuyện gì, bạn làm gì, kết quả", "…"], ["Điểm yếu của bạn?", "Một điểm thật, đang sửa bằng cách nào", "…"], ["Muốn lương bao nhiêu?", "Một khoảng, sau khi tra 3 tin tương tự", "…"], ["Bạn muốn hỏi gì?", "“Ba tháng đầu, làm sao biết em làm tốt?”", "…"],
      ], [
        ["Tell us about yourself", "What you do, what you do best, why here", "…"], ["Why us?", "One true thing you like about them", "…"], ["A time something went wrong?", "What happened, what you did, the result", "…"], ["Your weakness?", "A real one, and how you work on it", "…"], ["What salary?", "A range, after reading 3 similar adverts", "…"], ["Any questions?", "“After 3 months, how would you know I do well?”", "…"],
      ])) },
  ];
  return {
    parts,
    assumed: [role ? "" : t("Chưa rõ vị trí nên để trống chỗ đó", "No position given, so that is left blank"), t("Mỗi tin tuyển sửa CV một lần, không gửi một bản cho mọi nơi", "The CV is adapted to each advert, not sent to everyone")],
    summary: p(t("Bắt đầu từ tin tuyển, không phải từ CV. Chép 6 yêu cầu ra, ghi bằng chứng bên cạnh, rồi mới viết CV từ các bằng chứng đó.", "Start with the advert, not the CV. Copy out 6 demands, put your proof next to them, and build the CV from that."), t("Gửi trong giờ làm, và nhắc lại một lần sau 5 ngày nếu chưa có trả lời.", "Send it in office hours, and ask once more after 5 days without an answer.")),
    todo: [t("Điền số thật của bạn vào các chỗ “…”. Không có số thì ghi việc đã làm, đừng bịa.", "Put your real numbers where it says “…”. No number? Say what you did. Do not make one up."), t("Nhờ một người đọc CV trong 10 giây rồi hỏi họ nhớ gì.", "Let someone read the CV for 10 seconds and ask what they remember.")],
  };
}

function social(k: Kit): Built {
  const { f, vi, t, n, s, p } = k;
  const number = /(?<![\d.,])(\d{1,3}) (?:(?!tuan|thang|ngay|weeks?|months?|days?)\w+ )?(?:bai|posts?|captions?|video|noi dung)\b/.exec(f.text);
  const weeks = Math.min(f.weeks ?? 4, 12);
  const count = Math.min(Math.max(number ? Number(number[1]) : weeks * 3, 1), 200);
  const about = short(after(f, /\b(?:cho|for|ve|cua|about)\b/, SOMEBODY, 5) || t("cửa hàng của bạn", "your shop"), 40);
  const mix = share(count, [40, 30, 20, 10]);
  const kinds = t([["Giúp khách", "Trả lời câu khách hay hỏi"], ["Sản phẩm", "Một món, một tấm hình thật"], ["Hậu trường", "Ai làm, làm thế nào"], ["Mời mua", "Ưu đãi có ngày hết hạn"]], [["Useful", "Answers a question customers ask"], ["Product", "One item, one real photo"], ["Behind the scenes", "Who makes it, and how"], ["Offer", "A deal with an end date"]]);
  const used = kinds.map(([a, b], i) => [a, b, n(mix[i])]).filter((_, i) => mix[i]);
  const right = [t("Tổng", "Total"), "", n(count)];
  const off = Math.max(2, Math.round(count / 6));
  const per = share(count, Array.from({ length: weeks }, () => 1));
  const themes = t(["Giới thiệu, chào khách mới", "Món bán chạy nhất", "Người làm phía sau", "Lời khách nói, ưu đãi cuối tháng"], ["Who we are", "What sells best", "The people behind it", "What customers say, an offer"]);
  const parts: Piece[] = [
    { id: "questions", who: "gather", file: t("khach-hoi.csv", "questions.csv"), title: t("Khách hay hỏi gì", "What customers ask"), goal: t("6 câu lấy từ tin nhắn thật, câu nào cũng thành được một bài", "6 questions from real messages, each good for one post"),
      out: table(t("Mở hộp tin nhắn ra và chép lại", "Open your inbox and copy them out"), t(["Khách hỏi (đúng lời họ)", "Thành bài"], ["They ask (their words)", "Becomes a post"]), t([["Giá bao nhiêu? …", "Bảng giá, gồm những gì"], ["Mua ở đâu, giao thế nào? …", "Đường đi, cách đặt trong 3 bước"], ["Loại nào hợp với tôi? …", "So hai món, chọn món nào khi nào"], ["Dùng, giữ thế nào? …", "Một mẹo, một tấm hình"], ["Người khác thấy sao? …", "Lời khách, xin phép trước khi đăng"], ["Câu lạ nhất: …", "Trả lời vui, thật"]], [["What does it cost? …", "Prices and what is included"], ["Where do I buy it? …", "How to order in 3 steps"], ["Which one suits me? …", "Two items, and when to pick which"], ["How do I use or keep it? …", "One tip, one photo"], ["What do others say? …", "A customer’s words, with permission"], ["The oddest question: …", "An honest, funny answer"]])) },
    { id: "mix", who: "analyse", file: t("ti-le.csv", "mix.csv"), title: t("Mỗi loại bao nhiêu bài", "How many of each"), goal: t(`Các loại cộng lại đúng ${n(count)} bài`, `The kinds add up to ${s(count, "", "post")}`),
      out: table(t(`${n(count)} bài chia mấy loại`, `${s(count, "", "post")}, by kind`), t(["Loại", "Là gì", "Số bài"], ["Kind", "What it is", "Posts"]), [...used, right], t("Cứ 10 bài thì khoảng 1 bài mời mua. Tỉ lệ này là gợi ý, xem bài nào được hỏi nhiều rồi chỉnh.", "About 1 in 10 sells something. That is a suggestion: watch what people reply to and adjust.")),
      slip: [t(`Cộng lại là ${n(count)} bài, đang ghi ${n(count + off)}`, `These add up to ${n(count)}, it says ${n(count + off)}`), [right[0], "", n(count + off)], right] },
    { id: "calendar", who: "make1", needs: ["mix"], file: t("lich-dang.csv", "calendar.csv"), title: t("Lịch đăng", "Calendar"), goal: t(`${s(weeks, "tuần", "week")}, tổng đúng ${n(count)} bài như ti-le.csv`, `${s(weeks, "", "week")}, ${n(count)} in all, the same as mix.csv`),
      out: table(t(`Lịch ${s(weeks, "tuần", "week")}`, `${s(weeks, "", "week")} of posts`), t(["Tuần", "Chủ đề", "Số bài"], ["Week", "Theme", "Posts"]), [...per.map((posts, i) => [String(i + 1), themes[i % 4], n(posts)]), right], t("Chọn giờ đăng cố định, thử 2 tuần rồi so giờ nào nhiều người trả lời hơn.", "Post at the same hours for 2 weeks, then compare which hour gets more replies.")) },
    { id: "captions", who: "make2", file: t("bai-mau.txt", "captions.txt"), title: t("Bốn bài viết sẵn", "Four captions"), goal: t("4 bài, mỗi loại một bài, chỉ cần điền chỗ trống", "4 captions, one of each kind, with blanks to fill"),
      out: text(t(`Bài mẫu cho ${about}`, `Captions for ${about}`), ...t([
        "GIÚP KHÁCH: “Câu tụi mình được hỏi nhiều nhất: … ? Trả lời ngắn gọn: … . Bạn đang phân vân thì nhắn cho tụi mình ba điều: mua cho ai, dùng vào dịp nào, định chi bao nhiêu. Tụi mình gợi ý đúng hai lựa chọn, không gửi cả danh sách.”", "SẢN PHẨM: “Đây là … , món nhiều khách quay lại mua nhất. Giá … , xem hình thật ở bên. Muốn giữ phần cho cuối tuần, nhắn “giữ” kèm giờ bạn ghé là được.”", "HẬU TRƯỜNG: “Trước giờ mở cửa, đây là việc đầu tiên tụi mình làm: … . Mất … phút, ít ai thấy, nhưng bỏ qua là khách nhận ra ngay. Bạn đoán xem bước nào khó nhất?”", "MỜI MUA: “Từ … đến hết … , mua … được … . Chỉ cần nói bạn thấy bài này. Hết ngày là hết, tụi mình không gia hạn.”",
      ], ["USEFUL: “The question we hear most: … ? The short answer: … . Not sure yet? Send us three things: who it is for, what the occasion is, and what you want to spend. We send back two ideas, not a catalogue.”", "PRODUCT: “This is … , the one people come back for. It costs … , and the photo is the real thing. Want one kept for the weekend? Reply “keep” and the time you will drop by.”", "BEHIND THE SCENES: “This is the first thing we do before we open: … . It takes … minutes and hardly anyone sees it, but you would notice if we skipped it. Which step do you think is the hardest?”", "OFFER: “From … to … , buy … and get … . Just say you saw this post. When it is over, it is over.”"])) },
  ];
  return {
    parts,
    assumed: [number ? "" : t("Mỗi tuần đăng 3 bài", "3 posts a week"), f.weeks ? "" : t("Tính cho 4 tuần", "4 weeks")],
    summary: p(t(`${n(count)} bài trong ${weeks} tuần, trong đó ${n(mix[0])} bài trả lời câu khách hay hỏi. Bốn bài đầu đã có lời, chỉ cần điền chỗ trống và chụp hình.`, `${s(count, "", "post")} in ${s(weeks, "", "week")}, ${n(mix[0])} of them answering what customers ask. The first four are written: fill the blanks and take the photos.`), t("Chụp hình một buổi cho cả tuần, đừng chụp từng ngày.", "Take a week of photos in one go, not one a day.")),
    todo: [t("Thay chỗ “…” bằng giá, món, ngày thật.", "Replace every “…” with real prices, items and dates."), t("Lời khách và ảnh khách: xin phép rồi mới đăng.", "Customers’ words and photos: ask before you post them."), ...(vi || !f.date ? [] : [`The date you gave: ${f.date}.`])],
  };
}

function report(k: Kit): Built {
  const { f, t, n, p } = k;
  const talk = /thuyet trinh|slide|presentation|talk/.test(f.text);
  const said = /(?<![\d.,])(\d{1,3}) ?(?:phut|minutes?|mins?)\b/.exec(f.text);
  const pages = /(?<![\d.,])(\d{1,3}) ?(?:trang|pages?)\b/.exec(f.text);
  const slides = /(?<![\d.,])(\d{1,3}) ?slides?\b/.exec(f.text);
  const size = Math.min(Math.max(Number((talk ? said ?? slides : pages)?.[1] ?? (talk ? 10 : 5)), 3), 200);
  const unit = talk ? (said || !slides ? t("phút", "minutes") : "slides") : t("trang", "pages");
  const hit = /\b(?:ve|about|on|chu de|de tai)\b:? /.exec(f.text);
  const topic = short(hit ? f.raw.slice(hit.index + hit[0].length).split(/[,;.(]| trong \d| dài \d| cho (?:lớp|sếp)| in \d| for (?:my|the|our|class)| \d+ (?:slide|phút|trang|min|page)/i)[0] : "", 60) || t("… chủ đề", "… your topic");
  // Whole pages when there are enough of them, halves when there are not.
  const step = size >= 10 ? 1 : 0.5;
  const parted = share(size, [10, 15, 50, 15, 10], step);
  const sections = t([["Mở đầu", "Một câu trả lời thẳng câu hỏi"], ["Vì sao đáng quan tâm", "Ai bị ảnh hưởng, bao nhiêu"], ["Ba lý do", "Mỗi lý do một bằng chứng"], ["Điều chưa chắc", "Chỗ thiếu số, ý ngược lại"], ["Đề nghị", "Ai làm gì, trước ngày nào"]], [["Opening", "One line that answers the question"], ["Why it matters", "Who is affected, how many"], ["Three reasons", "One piece of proof each"], ["What is not certain", "Missing numbers, the other side"], ["What to do", "Who does what, by when"]]);
  const right = [t("Tổng", "Total"), "", n(size)];
  const over = Math.max(step, share(size, [20, 80], step)[0]);
  const parts: Piece[] = [
    { id: "sources", who: "gather", file: t("nguon.csv", "sources.csv"), title: t("Bằng chứng và nguồn", "Proof and sources"), goal: t("5 dòng, số nào cũng có nguồn và ngày lấy", "5 lines, every number with a source and a date"),
      out: table(t("Mỗi số một nguồn", "A source for every number"), t(["Cần chứng minh", "Tìm ở đâu", "Số, nguồn, ngày"], ["To prove", "Where to look", "Number, source, date"]), t([["Chuyện này lớn cỡ nào", "Cơ quan thống kê, số nội bộ", "…"], ["Đang tăng hay giảm", "Cùng một nguồn, 3 mốc thời gian", "…"], ["Lý do chính", "Nghiên cứu, người trong nghề", "…"], ["Một ví dụ cụ thể", "Hỏi trực tiếp một người", "…"], ["Ý ngược lại", "Người không đồng ý", "…"]], [["How big it is", "Statistics office, own data", "…"], ["Going up or down", "The same source, 3 dates", "…"], ["The main cause", "Studies, people in the field", "…"], ["One real example", "Ask one person directly", "…"], ["The other side", "Somebody who disagrees", "…"]]),
        t("Không có nguồn thì không đưa vào bài.", "No source, no place in the report.")) },
    { id: "point", who: "analyse", needs: ["sources"], file: t("y-chinh.md", "main-point.md"), title: t("Ý chính và ba lý do", "The point and three reasons"), goal: t("Ý chính nằm trong một câu, mỗi lý do dựa vào một dòng của nguon.csv", "One sentence, and each reason rests on a line of sources.csv"),
      out: text(t("Điền từ trên xuống", "Fill in from the top"), t(`Câu hỏi: … (người đọc muốn biết gì về ${topic}?)`, `The question: … (what does the reader want to know about ${topic}?)`), t("Trả lời trong một câu: “… nên … , vì … .”", "The answer in one sentence: “… should … , because … .”"), t("Lý do 1: … , vì theo … thì … .", "Reason 1: … , because according to … , … ."), t("Lý do 2: … , vì từ … đến … đã … .", "Reason 2: … , because from … to … it … ."), t("Lý do 3: … , như chuyện của … .", "Reason 3: … , as happened to … ."), t("Ai không đồng ý sẽ nói: … . Tôi trả lời: … .", "Someone who disagrees says: … . My answer: … ."), t("Thử: đọc riêng câu trả lời cho một người chưa biết gì. Họ hỏi lại “vì sao?” là được.", "Test: read only the answer to someone new to this. If they ask “why?”, it works.")) },
    { id: "outline", who: "make1", file: t("dan-bai.csv", "outline.csv"), title: talk ? t("Dàn bài thuyết trình", "Outline of the talk") : t("Dàn bài báo cáo", "Outline of the report"), goal: t(`5 phần cộng lại đúng ${n(size)} ${unit}`, `5 sections that add up to ${n(size)} ${unit}`),
      out: table(topic[0].toUpperCase() + topic.slice(1), t(["Phần", "Nói gì", unit[0].toUpperCase() + unit.slice(1)], ["Section", "What it says", unit[0].toUpperCase() + unit.slice(1)]), [...sections.map(([a, b], i) => [a, b, n(parted[i])]), right], talk ? t("Mỗi slide một ý, tiêu đề slide là một câu trọn. Tập nói có bấm giờ 2 lần.", "One idea a slide, with a full sentence as its title. Rehearse twice with a clock.") : t("Đọc riêng 5 dòng đầu của 5 phần. Vẫn hiểu là dàn bài tốt.", "Read only the first line of each section. If it still makes sense, the outline works.")),
      slip: [t(`Cộng lại là ${n(size + over)}, chỉ được ${n(size)} ${unit}`, `That adds up to ${n(size + over)}, the limit is ${n(size)} ${unit}`), [...sections[2], n(parted[2] + over)], [...sections[2], n(parted[2])]] },
    { id: "words", who: "make2", file: t("loi-mo-ket.md", "words.md"), title: talk ? t("Lời mở, lời kết, câu bị hỏi", "First words, last words, questions") : t("Đoạn mở, đoạn kết, trang đầu", "First and last paragraph"), goal: t("Mở và kết đều dưới 60 chữ, có sẵn 4 câu trả lời", "Opening and ending under 60 words each, 4 answers ready"),
      out: text(talk ? t("Nói gì khi run", "What to say when nervous") : t("Hai đoạn khó viết nhất", "The two hardest paragraphs"), t(`Mở: “${talk ? `Trong ${said ? n(size) : "…"} phút tới, tôi` : "Bài này"} trả lời một câu hỏi: … ? Câu trả lời là … . Có ba lý do.”`, `Opening: “${talk ? `In the next ${said ? n(size) : "…"} minutes I` : "This report"} will answer one question: … ? The answer is … . There are three reasons.”`),
        t("Kết: “Nếu chỉ nhớ một điều, hãy nhớ … . Việc cần làm là … , trước ngày … , người lo là … .”", "Ending: “If you remember one thing, make it … . The next step is … , by … , and … will do it.”"), t("Bốn câu dễ bị hỏi:", "Four questions to expect:"), t("Số này ở đâu ra? … nguồn, ngày.", "Where is that number from? … source, date."), t("Tốn bao nhiêu? … hoặc “tôi chưa có số, tôi gửi trước ngày …”.", "What does it cost? … or “I do not have it yet, I will send it by …”."), t("Không làm gì thì sao? …", "What if we do nothing? …"), t("Sao không chọn cách khác? …", "Why not another way? …")) },
  ];
  return {
    parts,
    assumed: [(talk ? said ?? slides : pages) ? "" : talk ? t("Chưa có thời lượng nên tính thử 10 phút", "No length given, so this counts with 10 minutes") : t("Chưa có độ dài nên tính thử 5 trang", "No length given, so this counts with 5 pages"), t("Người nghe chưa biết gì về chủ đề", "The audience is new to the topic")],
    summary: p(t(`Viết câu trả lời trước, dàn bài sau. ${n(size)} ${unit} thì ba lý do được ${n(parted[2])}, phần còn lại càng gọn càng tốt.`, `Write the answer first and the outline second. Of ${n(size)} ${unit}, ${n(parted[2])} go to the three reasons. Keep the rest short.`), t("Lời mở và lời kết đã có khung, điền xong là dùng được.", "The opening and the ending are ready: fill in the blanks and use them.")),
    todo: [t("Tìm số và nguồn thật cho nguon.csv. Ở đây chưa có số nào.", "Find real numbers and sources for sources.csv. There are none here."), f.date ? t(`Hạn là ${f.date}: để ra một ngày cuối chỉ để đọc lại.`, `It is due ${f.date}: keep the last day for reading it again.`) : t("Ghi ngày nộp, để ra một ngày cuối chỉ để đọc lại.", "Note the due date and keep the last day for reading it again.")],
  };
}

function website(k: Kit): Built {
  const { f, t, p } = k;
  const about = short(after(f, /\b(?:cho|for|gioi thieu|cua|about)\b/, SOMEBODY, 5) || (/bán\s|sell/i.test(f.raw) ? after(f, /\b(?:ban|sell(?:ing)?|sells)\b/, /^(?:hang|online|do|things|stuff)\b/, 5) : "") || t("Tên cửa hàng", "Your business"), 40);
  const title = about[0].toUpperCase() + about.slice(1);
  const hours = t("8:00 đến 20:00", "8:00 to 20:00");
  const line = t(`Giờ mở cửa: ${hours} (giờ ví dụ)`, `Open ${hours} (example hours)`);
  const parts: Piece[] = [
    { id: "collect", who: "gather", file: t("can-gom.csv", "collect.csv"), title: t("Gom đủ rồi mới làm trang", "Collect before you build"), goal: t("8 thứ, thứ nào cũng ghi ai gửi", "8 things, each with who sends it"),
      out: table(t("Cần có trong tay", "What you need first"), t(["Cần gì", "Ai gửi", "Có chưa"], ["What", "Who sends it", "Got it?"]), t(["Tên và một câu nói bạn làm gì", "3 đến 5 dịch vụ, kèm giá", "Địa chỉ, giờ mở cửa", "Số điện thoại, Zalo", "5 ảnh thật, chụp ngang", "3 lời khách, đã xin phép", "Logo hoặc màu quen dùng", "Tên miền muốn mua"], ["Name and one line on what you do", "3 to 5 services with prices", "Address, opening hours", "Phone, messaging app", "5 real photos, landscape", "3 customer quotes, with permission", "Logo, or your colours", "The web address you want"]).map((one) => [one, "…", "…"])) },
    { id: "words", who: "make1", file: t("loi-tren-trang.md", "copy.md"), title: t("Chữ trên trang", "Words for the page"), goal: t("Câu đầu nói rõ bán gì, cho ai, ở đâu. Có giờ mở cửa", "The first line says what, for whom and where. Has the opening hours"),
      out: text(title, t("Câu đầu trang: “… (bán gì) cho … (ai) ở … (khu vực).”", "First line: “… (what) for … (whom) in … (where).”"), t("Câu thứ hai: “Khác chỗ khác ở điểm … .”", "Second line: “What makes us different: … .”"), t("Dịch vụ: … tên, … gồm gì, … giá, … mất bao lâu.", "Service: … name, … what is included, … price, … how long."), t("Về chúng tôi: “Mở từ năm … . Người làm là … . Chúng tôi không … , vì … .”", "About: “Open since … . Run by … . We never … , because … .”"), line, t("Hỏi nhanh: Có cần đặt trước không? … Trả tiền thế nào? … Đổi lịch được không? …", "Quick questions: Do I need to book? … How do I pay? … Can I change the time? …")) },
    { id: "page", who: "make2", needs: ["words"], file: t("trang-chu.html", "home.html"), title: t("Trang chủ, bản thử", "Home page, first try"), goal: t("Bấm thử được trên điện thoại, giờ mở cửa giống trong bài viết", "Works on a phone, with the same opening hours as copy.md"),
      out: { type: "page", title, intro: t(`Bạn cần gì? Chọn rồi gửi, chúng tôi gọi lại. ${line}.`, `What do you need? Choose, send, and we call you back. ${line}.`), items: t(["Dịch vụ 1: … ghi tên, giá", "Dịch vụ 2: … ghi tên, giá", "Dịch vụ 3: … ghi tên, giá"], ["Service 1: … name, price", "Service 2: … name, price", "Service 3: … name, price"]).map((name) => ({ name, price: 0 })), button: t("Gửi yêu cầu", "Send request"), color: "#2f55c4" },
      slip: [t("Trang ghi đóng 18:00, bài viết ghi 20:00", "The page closes at 18:00, copy.md says 20:00"), t("8:00 đến 18:00", "8:00 to 18:00"), hours] },
    { id: "test", who: "analyse", needs: ["words", "page"], file: t("kiem-tra.csv", "before-launch.csv"), title: t("Thử trước khi mở", "Test before you launch"), goal: t("7 bước thử, bước nào cũng thấy được là đạt hay không", "7 tests, each clearly passed or not"),
      out: table(t("Thử trên điện thoại thật", "Test on a real phone"), t(["Thử gì", "Đạt khi", "Đạt?"], ["Test", "Passed when", "OK?"]), t([
        ["Đưa người lạ xem 5 giây", "Họ nói đúng bạn bán gì", "…"], ["Bấm số điện thoại", "Máy gọi đúng số", "…"], ["Gửi thử yêu cầu", "Bạn nhận được trong 1 phút", "…"], ["Tìm địa chỉ trên bản đồ", "Ra đúng cửa", "…"], ["Mở bằng 4G, tắt wifi", "Hiện trong 3 giây", "…"], ["So giờ, giá với bài viết", "Giống hệt nhau", "…"], ["Đọc to cả trang", "Không vấp, không sai tên", "…"],
      ], [
        ["Show a stranger for 5 seconds", "They can say what you sell", "…"], ["Tap the phone number", "It calls the right one", "…"], ["Send a test request", "You get it within a minute", "…"], ["Look up the address on a map", "It is your door", "…"], ["Open it without wifi", "It shows within 3 seconds", "…"], ["Compare hours and prices with the copy", "Exactly the same", "…"], ["Read the page aloud", "No stumbles, no wrong names", "…"],
      ])) },
  ];
  return {
    parts,
    assumed: [t("Một trang là đủ để bắt đầu", "One page is enough to start with"), t("Khách sẽ xem bằng điện thoại là chính", "Most people will look on a phone")],
    summary: p(t("Một trang, một nút, một số điện thoại. Có chữ và ảnh thật rồi mới chọn mẫu, làm ngược lại sẽ phải sửa hai lần.", "One page, one button, one phone number. Get the real words and photos before you choose a template."), t("Bản thử bên dưới bấm được. Đưa khung chữ và trang này cho người làm web, hoặc chép vào một công cụ làm trang.", "You can click the page below. Hand the words and the page to whoever builds it, or copy them into a site builder.")),
    todo: [t("Thay giờ ví dụ bằng giờ mở cửa thật, ở cả hai nơi.", "Replace the example hours with your own, in both places."), t("Tên miền và chỗ đặt trang tốn tiền mỗi năm: hỏi giá gia hạn, không chỉ giá năm đầu.", "A web address costs money every year: ask for the renewal price, not only the first year.")],
  };
}
export const WORK = { shop, study, cv, social, report, website };
