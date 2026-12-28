import { after, numberOf, short } from "./facts";
import { PRODUCT } from "./match";
import { share, table, text, type Built, type Kit } from "./kit";

function letter(k: Kit): Built {
  const { f, t, m, p } = k;
  const about = short(f.raw, 80);
  const kind = /tu choi|khong nhan|refus|declin|turn down|say no/.test(f.text) ? 0 : /xin loi|apolog|sorry/.test(f.text) ? 1 : /khieu nai|phan nan|complain/.test(f.text) ? 2 : /nhac|doi (?:tien|no)|remind|overdue|unpaid|chase/.test(f.text) ? 3 : 4;
  // A date after “before” is when the answer is needed. Any other date is when it happened.
  const spot = f.date ? f.raw.indexOf(f.date) : -1;
  const due = spot >= 0 && /\b(?:truoc|cham nhat|han|by|before|until)(?: ngay)? $/.test(f.text.slice(0, spot)) ? f.date! : "";
  const by = due || t("… ghi ngày", "… date");
  const on = f.date && !due ? f.date : "";
  const sum = f.money && kind === 3 ? m(f.money.value) : "";
  const asks = t([
    `Nếu anh/chị cần, em có thể gợi ý: … ghi một cách khác. Anh/chị cho em biết trước ${by} nhé.`, `Em xin lỗi vì chuyện này. Em sẽ … ghi việc sửa, xong trước ${by}.`, `Em đề nghị anh/chị … ghi đúng một việc, và trả lời em trước ${by}.`, sum ? `Nhờ anh/chị xem lại và chuyển giúp em ${sum} trước ${by}.` : `Nhờ anh/chị xem và … ghi đúng một việc trước ${by}.`, `Em muốn nhờ anh/chị … ghi đúng một việc, trước ${by}.`,
  ], [
    `What I can suggest is: … one other way. Please tell me by ${by} if that helps.`, `I am sorry about this. I will … how you put it right, by ${by}.`, `Please … one clear thing, and reply by ${by}.`, sum ? `Please have a look and send the ${sum} by ${by}.` : `Please have a look and … one clear thing by ${by}.`, `I would like to ask you to … one clear thing by ${by}.`,
  ])[kind];
  const right = kind === 0 ? t("Em đã đọc kỹ đề nghị của anh/chị. Lần này em chưa nhận được, vì … ghi lý do bằng một câu.", "I have read your request with care. I have to say no this time, because … your reason, in one sentence.")
    : sum ? t(`Theo em ghi lại thì khoản ${sum} của ngày ${on || "… ghi ngày"} tới nay chưa thấy về.`, `This is what I have written down: ${sum} from ${on || "… date"} has not arrived yet.`)
    : t(`Theo em ghi lại thì ngày ${on || "…"} đã xảy ra việc: … kể bằng một câu, chỉ kể việc.`, `This is what I have written down: on ${on || "… date"}, … what happened, in one sentence, facts only.`);
  const wrong = t("Lần nào anh/chị cũng làm sai và không bao giờ chịu nghe.", "You always get this wrong and you never listen.");
  const subject = t(["Trả lời về … ghi tên việc", "Xin lỗi về … ghi tên việc", "Đề nghị xử lý … ghi tên việc", sum ? `Nhắc lại khoản ${sum}` : "Nhắc lại: … ghi tên việc", "Trao đổi về … ghi tên việc"], ["Your request about … subject", "Sorry about … subject", "A problem with … subject", `A reminder about ${sum || "… subject"}`, "About … subject"])[kind];
  return {
    parts: [
      { id: "facts", who: "gather", file: t("su-viec.csv", "facts.csv"), title: t("Việc gì đã xảy ra", "What happened"), goal: t("6 dòng, chỉ ghi điều chứng minh được", "6 lines, only what you can show"),
        out: table(t("Ghi ra trước khi viết", "Write this down first"), t(["Cần rõ", "Ghi ở đây"], ["To settle", "Write here"]), [[t("Bạn cần viết", "What you need"), about], ...t(["Gửi cho ai, quen tới mức nào", "Việc gì, ngày nào, có gì làm chứng", "Phần nào là lỗi của mình", "Muốn họ làm đúng một việc gì", "Hạn trả lời"], ["Who it is for, and how well you know them", "What happened, when, and what shows it", "What was your own mistake", "The one thing you want them to do", "Answer needed by"]).map((line, i) => [line, i === 4 && due ? due : "…"])]) },
      { id: "draft", who: "make1", needs: ["facts"], file: t("email.md", "email.md"), title: t("Email", "The email"), goal: t("Dưới 120 chữ, một việc cần làm và một hạn trả lời, không câu nào trách móc", "Under 120 words, one request, one date, and no blame"),
        out: text(t(`Tiêu đề: ${subject}`, `Subject: ${subject}`), ...t(["Chào anh/chị … ghi tên,", right, asks, "Nếu em hiểu sai chỗ nào, anh/chị cho em biết nhé. Cần thì mình gọi 10 phút.", "Cảm ơn anh/chị,\n… ghi tên bạn"], ["Hello … name,", right, asks, "If I got something wrong, please tell me. We can also talk for 10 minutes.", "Thank you,\n… your name"])),
        slip: [t("Câu này trách người đọc. Kể việc thôi thì họ mới chịu giải quyết", "This sentence blames the reader. Tell only what happened, so they can act on it"), wrong, right] },
      { id: "short", who: "make2", file: t("tin-nhan.md", "message.md"), title: t("Bản ngắn để nhắn tin", "A short message"), goal: t("2 tin, mỗi tin dưới 40 chữ", "2 messages, each under 40 words"),
        out: text(t("Nhắn khi không tiện gửi email", "When an email is too much"), ...t(["Báo trước: “Chào anh/chị, em vừa gửi email về … ghi tên việc. Anh/chị xem giúp em khi rảnh nhé.”", `Nhắc lại sau 3 ngày: “Anh/chị xem email em gửi hôm … ghi ngày chưa ạ? Em cần câu trả lời trước ${by} để làm tiếp.”`, "Đang bực thì viết xong để đó, sáng mai đọc lại rồi mới gửi."],
          ["To let them know: “Hello, I just sent you an email about … subject. Please have a look when you can.”", `A reminder after 3 days: “Did you see my email of … date? I need an answer by ${by} to go on.”`, "Angry? Write it, leave it, and read it again tomorrow before you send it."])) },
      { id: "answers", who: "analyse", needs: ["draft"], file: t("neu-ho-noi.csv", "if-they-say.csv"), title: t("Họ trả lời thì sao", "If they answer"), goal: t("4 kiểu trả lời, kiểu nào cũng có sẵn một câu đáp", "4 kinds of answer, each with a reply ready"),
        out: table(t("Chuẩn bị sẵn", "Be ready"), t(["Họ nói", "Bạn đáp"], ["They say", "You say"]), t([["Đồng ý", "Cảm ơn anh/chị. Em ghi lại: … việc, xong ngày … "], ["Không đồng ý", "Em hiểu. Theo anh/chị thì cách nào làm được?"], ["Nổi nóng", "Em muốn giải quyết cho xong. Mình gọi lúc nào thì tiện?"], ["Im lặng", "Nhắc một lần sau 3 ngày, rồi gọi hoặc nhờ người phụ trách"]], [["Yes", "Thank you. So we agree on … what, by … when"], ["No", "I understand. What would work for you?"], ["They get angry", "I would like to solve this. When can we talk?"], ["Nothing", "Remind them once after 3 days, then call or ask who is in charge"]]).map(([a, b]) => [a, b.trim()])) },
    ],
    assumed: [t("Viết cho người bạn cần giữ quan hệ, nên giọng lịch sự", "You want to stay on good terms, so it is polite"), t("Tên và sự việc chưa có nên để trống", "Names and facts are left open")],
    summary: p(kind === 0 ? t("Email có bốn phần: chào, nói không kèm một lý do, gợi ý cách khác, hẹn ngày trả lời.", "The email has four parts: hello, a clear no with one reason, another way, and a date for the answer.") : t("Email có bốn phần: chào, kể việc, xin đúng một điều, hẹn ngày trả lời.", "The email has four parts: hello, what happened, one request, and a date for the answer."), t("Ghi sự việc ra trước, rồi điền vào chỗ trống.", "Write down the facts first, then fill in the gaps.")),
    todo: [t("Điền tên, ngày và sự việc, rồi đọc to một lần trước khi gửi.", "Fill in names, dates and facts, then read it aloud once."), t("Có dính tới hợp đồng, kiện tụng hay sa thải thì nhờ luật sư đọc trước khi gửi.", "If it touches a contract, a dismissal or a court case, have a lawyer read it first.")],
  };
}

function quotes(k: Kit): Built {
  const { f, t, n, m, p } = k;
  const total = f.money?.value ?? 0;
  const said = /(?<![\d.,])(\d{1,2}|hai|ba|bon|nam|sau|two|three|four|five|six) (?:\w+ )?(?:bao gia|noi|ben|cong ty|nha cung cap|quotes?|bids|offers|suppliers|companies)\b/.exec(f.text);
  const offers = Math.min(6, Math.max(2, said ? numberOf(said[1]) : 3));
  const letters = [..."ABCDEF"].slice(0, offers);
  const names = letters.map((one) => t(`Nơi ${one}`, `Offer ${one}`));
  /** Price, delivery, fitting, tax. B asks the least and costs the most, however many there are. */
  const example = [[100, 0, 0, 0], [85, 5, 6, 8], [92, 3, 4, 0], [96, 0, 5, 0], [90, 4, 5, 3], [94, 2, 4, 3]].slice(0, offers);
  const cash = (value: number) => (value ? t(`${n(value * 1e5)} đ`, `$${n(value * 10)}`) : t("đã gồm", "included"));
  const all = example.map((costs) => cash(costs.reduce((sum, one) => sum + one, 0)));
  const right = [t("Tổng", "Total"), ...all];
  return {
    parts: [
      { id: "same", who: "gather", file: t("can-lam-gi.csv", "the-job.csv"), title: t("Cần làm đúng những gì", "What exactly you need"), goal: t("7 dòng, ghi một lần rồi gửi giống nhau cho mọi nơi", "7 lines, written once and sent to everyone alike"),
        out: table(t("Mọi nơi báo giá trên cùng một đề", "Everyone prices the same thing"), t(["Mục", "Ghi ở đây"], ["What", "Write here"]), t(["Việc hoặc món cần mua", "Số lượng, kích thước", "Chất lượng thấp nhất chấp nhận được", "Nơi giao, nơi làm", "Ngày cần xong", "Có gồm lắp đặt, dọn dẹp không", "Bảo hành"], ["Work or item", "Amount and size", "Lowest quality you accept", "Where", "When it must be done", "Fitting and cleaning included?", "Guarantee"]).map((line) => [line, "…"])) },
      { id: "compare", who: "analyse", needs: ["same"], file: t("so-sanh.csv", "compare.csv"), title: t("So từng khoản", "Compare line by line"), goal: t(`4 khoản và tổng của ${n(offers)} nơi, cộng lại vẫn đúng`, `4 costs and a total for ${n(offers)} offers, right when added again`),
        out: table(t("Giá thấp nhất chưa chắc rẻ nhất (số ví dụ)", "The lowest price is not always the cheapest (example numbers)"), [t("Khoản", "Cost"), ...names], [...t(["Giá báo", "Vận chuyển", "Lắp đặt", "Thuế, phí khác"], ["Price", "Delivery", "Fitting", "Tax and fees"]).map((name, i) => [name, ...example.map((costs) => cash(costs[i]))]), right],
          t("Nơi B báo thấp nhất nhưng cộng lại thành đắt nhất. Xóa số ví dụ, điền số thật.", "Offer B has the lowest price and ends up the most expensive. Replace the example with real numbers.")),
        slip: [t("Tổng của nơi B mới tính giá báo, còn thiếu 3 khoản", "The total of offer B is only the price. 3 costs are missing"), right.map((cell, i) => (i === 2 ? cash(example[1][0]) : cell)), right] },
      { id: "send", who: "make1", file: t("xin-bao-gia.md", "ask-for-a-quote.md"), title: t("Tin nhắn xin báo giá", "Ask for a quote"), goal: t("Một tin gửi được ngay, có 5 điều cần trả lời", "One message ready to send, with 5 things to answer"),
        out: text(t(`Gửi giống nhau cho ${n(offers)} nơi`, `Send the same to all ${n(offers)}`), ...t(["“Chào anh/chị, tôi cần … ghi việc theo bảng đính kèm. Nhờ anh/chị báo giá và ghi rõ:", "1. Giá từng khoản, đã gồm thuế chưa?", "2. Khoản nào có thể tính thêm, khi nào?", "3. Bao lâu thì xong?", "4. Trả tiền làm mấy lần?", "5. Bảo hành bao lâu, báo giá này có hạn tới ngày nào?", "Tôi sẽ trả lời mọi nơi vào ngày … ghi ngày. Cảm ơn anh/chị.”"],
          ["“Hello, I need … the job, as in the list attached. Please send me a price with:", "1. The cost of each item. Is tax included?", "2. What could cost extra, and when?", "3. How long will it take?", "4. In how many payments?", "5. How long is the guarantee, and until when is this price valid?", "I will answer everyone on … date. Thank you.”"])) },
      { id: "more", who: "make2", file: t("ngoai-gia.csv", "beyond-price.csv"), title: t("Ngoài giá còn gì", "Beyond the price"), goal: t(`6 điều để hỏi, có cột cho ${n(offers)} nơi`, `6 things to ask, with a column for ${n(offers)} offers`),
        out: table(t("Giá gần nhau thì nhìn vào đây", "When the prices are close"), [t("Điều cần biết", "To find out"), ...names], t(["Trả lời trong mấy ngày", "Bao lâu thì xong", "Bảo hành mấy tháng", "Phải đưa trước bao nhiêu", "Có khách cũ để hỏi không", "Có giấy tờ, hóa đơn không"], ["Days to answer", "Time to finish", "Months of guarantee", "Paid up front", "A past customer to ask", "Papers and invoice"]).map((line) => [line, ...names.map(() => "…")])) },
    ],
    assumed: [t(`So ${n(offers)} nơi`, `${n(offers)} offers to compare`), total ? t(`${m(total)} là mức cao nhất, đã gồm mọi phí`, `${m(total)} is the most you want to pay, with all fees`) : t("Chưa có mức chi", "No budget given")],
    summary: p(t(`Viết ra đúng một yêu cầu, gửi giống nhau cho ${n(offers)} nơi, rồi so tổng chứ đừng so giá báo.`, `Write one request, send it to ${n(offers)} places, then compare the totals and not the prices.`), total ? t(`Nơi nào cộng đủ phí mà vượt ${m(total)} thì loại, hoặc bớt việc.`, `Drop any offer above ${m(total)} with all fees, or ask for less.`) : ""),
    todo: [t("Thay số ví dụ bằng báo giá thật.", "Replace the example with your real quotes."), t("Giá thấp hơn hẳn các nơi khác thì hỏi thiếu khoản nào, trước khi mừng.", "One price far below the others? Ask what is missing first."), t("Việc lớn thì nhờ người rành hợp đồng đọc trước khi ký.", "For a big job, have someone who knows contracts read it before you sign.")],
  };
}

function school(k: Kit): Built {
  const { f, t, n, p, at, date, time } = k;
  const named = f.people ?? (Number(/(?<![\d.,/])(\d{1,4}) (?:phu huynh|em|be|chau|parents|families|pupils|kids|gia dinh)\b/.exec(f.text)?.[1]) || undefined);
  const people = named ?? 35;
  const shown = people > 50 ? 40 : people;
  // “Lúc 8 giờ” is when it starts, “2 giờ” and “90 phút” are how long it takes.
  const [, count, half] = /(?<!\b(?:luc|vao|at) )(?<![\d.,])(\d+(?:[.,]\d+)?|mot|hai|ba|one|two|three) ?(?:tieng|hours?|gio(?! ?(?:\d|sang|trua|chieu|toi)))\b( ruoi| and a half)?/.exec(f.text) ?? [];
  const said = Number(/(?<![\d.,])(\d{2,3}) ?(?:phut|minutes?|mins?)\b/.exec(f.text)?.[1] ?? 0) || (count ? Math.round((numberOf(count) + (half ? 0.5 : 0)) * 60) : 0);
  const minutes = said >= 15 && said <= 300 ? said : 60;
  const spans = share(minutes, [5, 15, 15, 20, 5], minutes % 5 ? 1 : 5);
  const steps = t([["Đón, điểm danh", "Người đón"], ["Tình hình chung của lớp", "Giáo viên"], ["Kế hoạch và khoản cần góp ý", "Giáo viên"], ["Phụ huynh hỏi, góp ý", "Mọi người"], ["Chốt việc, hẹn gặp riêng", "Giáo viên"]], [["Welcome, sign in", "Host"], ["How the class is doing", "Teacher"], ["Plans, and what needs a decision", "Teacher"], ["Questions from parents", "Everyone"], ["What was agreed, private talks", "Teacher"]]);
  const rows = steps.map(([name, who], i) => [name, n(spans[i]), who]);
  return {
    parts: [
      { id: "list", who: "gather", file: t("diem-danh.csv", "sign-in.csv"), title: t("Danh sách phụ huynh", "Sign-in sheet"), goal: t(`Đủ ${n(people)} dòng, có ô ghi đến và hẹn riêng`, `${n(people)} lines, with room for who came and who wants a talk`),
        out: table(t(`${n(people)} phụ huynh`, `${n(people)} ${people === 1 ? "parent" : "parents"}`), t(["#", "Học sinh", "Đến?", "Hẹn riêng?"], ["#", "Pupil", "Here?", "Private talk?"]), [...Array.from({ length: shown }, (_, i) => [String(i + 1), "…", "…", "…"]), ...(people > shown ? [[`${shown + 1}–${n(people)}`, t("chép thêm dòng", "copy the row"), "", ""]] : [])], t("Không ghi điểm hay chuyện riêng của em nào vào tờ này, vì ai cũng nhìn thấy.", "No marks or private matters on this sheet: everybody can read it.")) },
      { id: "agenda", who: "analyse", file: t("chuong-trinh.csv", "agenda.csv"), title: t("Chương trình", "The agenda"), goal: t(`5 phần cộng lại đúng ${n(minutes)} phút`, `5 parts, ${n(minutes)} minutes in all`),
        out: table(t(`Họp trong ${n(minutes)} phút`, `${n(minutes)} minutes`), t(["Phần", "Phút", "Ai nói"], ["Part", "Minutes", "Who"]), [...rows, [t("Tổng", "Total"), n(minutes), ""]], t("Để nhiều phút nhất cho phụ huynh hỏi. Chuyện của từng em thì hẹn riêng.", "Questions get the most time. Talk about one child in private.")),
        slip: [t(`Phần hỏi đáp dài thêm 10 phút, cộng lại vượt ${n(minutes)} phút`, `Questions got 10 minutes more, so it runs over ${n(minutes)}`), [rows[3][0], n(spans[3] + 10), rows[3][2]], rows[3]] },
      { id: "invite", who: "make1", file: t("thu-moi.md", "invitation.md"), title: t("Thư mời", "The invitation"), goal: t("Có ngày, giờ, nơi họp, và 1 cách báo bận", "Has the date, time, place and 1 way to say you cannot come"),
        out: text(t("Mời họp phụ huynh", "Parents' meeting"), ...t([`Kính mời phụ huynh em … ghi tên tới buổi họp lớp … ghi lớp.`, `Ngày: ${date}\nGiờ: ${time}, trong ${n(minutes)} phút\nNơi: … ghi phòng`, "Chúng ta sẽ nói về: tình hình lớp, kế hoạch sắp tới, và câu hỏi của phụ huynh.", "Anh chị muốn hỏi gì xin gửi trước cho tôi. Bận thì nhắn tôi, tôi gửi lại phần tóm tắt và hẹn gọi riêng.", "Trân trọng,\n… ghi tên, số điện thoại"],
          ["Dear parents of … name,", `You are invited to the meeting of class … class.`, `Date: ${date}\nTime: ${time}, for ${n(minutes)} minutes\nPlace: … room`, "We will talk about how the class is doing, what comes next, and your questions.", "Send me questions beforehand if you like. If you cannot come, tell me: I will send you the notes and find a time to call.", "Kind regards,\n… name and phone number"])) },
      { id: "when", who: "make2", needs: ["agenda"], file: t("viec-can-lam.csv", "to-do.csv"), title: t("Việc trước và sau buổi họp", "Before and after"), goal: t("6 mốc, mốc nào cũng có một việc", "6 moments, each with something to do"),
        out: table(t("Theo thứ tự", "In order"), t(["Khi nào", "Làm gì", "Xong?"], ["When", "What to do", "Done?"]), [
          [at(t("Trước 2 tuần", "2 weeks before"), -14), t("Đặt phòng, gửi thư mời", "Book the room, send the invitation"), "…"], [at(t("Trước 1 tuần", "1 week before"), -7), t("Gom câu hỏi của phụ huynh", "Collect the questions"), "…"], [at(t("Trước 1 ngày", "1 day before"), -1), t("Nhắn nhắc, in chương trình và điểm danh", "Send a reminder, print the agenda and sign-in"), "…"], [t("Trước 30 phút", "30 minutes before"), t("Xếp ghế, thử máy chiếu, để nước", "Set out chairs and water, test the screen"), "…"], [t("Trong buổi họp", "At the meeting"), t("Cử một người ghi lại điều đã chốt", "One person writes down what is agreed"), "…"], [at(t("Sau 1 ngày", "1 day after"), 1), t("Gửi tóm tắt cho mọi phụ huynh, gọi các hẹn riêng", "Send the notes to all parents, call who asked"), "…"],
        ]) },
    ],
    assumed: [t("Bạn là người tổ chức buổi họp", "You are running the meeting"), named ? "" : t("Chưa rõ sĩ số nên tính 35 phụ huynh", "You did not say how many, so this is for 35 parents"), minutes === said ? "" : t("Họp 60 phút", "It takes 60 minutes")],
    summary: p(t(`Buổi họp ${n(minutes)} phút, trong đó ${n(spans[3])} phút để phụ huynh hỏi.`, `A meeting of ${n(minutes)} minutes, with ${n(spans[3])} for questions.`), t("Gửi thư mời trước 2 tuần và tóm tắt sau 1 ngày, để người bận cũng nắm được.", "Invite 2 weeks before and send notes a day after, so nobody who was busy misses out.")),
    todo: [t("Điền lớp, phòng và tên trong thư mời.", "Fill in the class, room and names."), t("Khoản đóng góp nào cũng phải theo quy định của trường. Hỏi ban giám hiệu trước.", "Anything about money has to follow the rules of the school. Ask the head first.")],
  };
}

function hire(k: Kit): Built {
  const { f, t, n, m, p } = k;
  const heads = "(?: (?:\\d{1,3}|mot|hai|ba|bon|nam|two|three|four|five))?";
  const role = after(f, new RegExp(`\\b(?:tuyen dung|tuyen(?: them)?|hiring|hire|recruit)${heads}\\b`), /^(?:nhan vien|nguoi|staff|people|someone|somebody|an? employee|employees?|nhan su|\d.*)$/, 9).replace(/[ ]+(?:lương|luong|paying|paid)(?: .*)?$/i, "") || t("nhân viên", "staff");
  const wanted = numberOf(new RegExp(`\\b(?:tuyen dung|tuyen(?: them)?|hiring|hire|recruit)(${heads}) `).exec(f.text)?.[1].trim() || "1") || 1;
  const post = wanted > 1 ? `${n(wanted)} ${role}` : role;
  const weights = [35, 25, 20, 20];
  const names = t(["Làm được việc chính", "Đúng giờ, giữ lời", "Nói chuyện với khách, đồng nghiệp", "Chịu học"], ["Can do the main job", "On time, keeps promises", "Good with customers and the team", "Willing to learn"]);
  const [a, b] = [[8, 7, 6, 9], [9, 5, 7, 6]];
  const [one, two] = [a, b].map((marks) => marks.reduce((all, mark, i) => all + (mark * weights[i]) / 10, 0));
  const right = [t("Tổng", "Total"), "100", n(one), n(two)];
  const per = (words: string) => new RegExp(`(?:/|\\b(?:mot|moi|hang|an?|per|every)) ?(?:${words})\\b`).test(f.text);
  const time = per("gio|tieng|hour|hr|h") || /\bhourly\b/.test(f.text) ? t(" một giờ", " an hour") : per("ngay|day") ? t(" một ngày", " a day") : per("tuan|week") ? t(" một tuần", " a week") : per("thang|month") || /\bmonthly\b/.test(f.text) || (f.money?.sign === "đ" && f.money.value >= 1e6) ? t(" một tháng", " a month") : per("nam|year") ? t(" một năm", " a year") : t(", tính theo … ghi giờ hay tháng", " for each … hour or month");
  const pay = f.money ? `${m(f.money.value)}${time}` : t("… ghi mức lương", "… add the pay");
  return {
    parts: [
      { id: "job", who: "gather", file: t("mo-ta-viec.csv", "the-job.csv"), title: t("Cần người làm gì", "What the job is"), goal: t("7 dòng, việc bắt buộc tách khỏi việc biết thì tốt", "7 lines, with what is a must kept apart from what is nice to have"),
        out: table(t("Ghi trước khi đăng tin", "Settle this before you post"), t(["Mục", "Ghi ở đây"], ["About", "Write here"]), [[t("Vị trí", "Role"), post], [t("Lương", "Pay"), pay], ...t(["3 việc làm mỗi ngày", "Bắt buộc phải biết", "Biết thì tốt, không thì mình dạy", "Giờ làm, ngày nghỉ", "Ai chỉ việc tuần đầu"], ["3 things done every day", "Must know", "Nice to know, or you teach it", "Hours and days off", "Who shows them round in week one"]).map((line) => [line, "…"])]) },
      { id: "post", who: "make1", needs: ["job"], file: t("tin-tuyen.md", "job-post.md"), title: t("Tin tuyển người", "The job post"), goal: t("Đủ 5 điều: việc, giờ, lương, nơi làm, cách nộp", "All 5: work, hours, pay, place and how to apply"),
        out: text(t(`Tuyển ${post}`, `We are hiring: ${post}`), ...t(["Việc mỗi ngày: … ghi 3 việc.", "Giờ làm: … ghi ca, ngày nghỉ.", `Lương: ${pay}, trả ngày … ghi ngày.`, "Nơi làm: … ghi địa chỉ.", "Cần: … ghi 2 điều bắt buộc. Chưa biết việc khác thì chúng tôi chỉ.", "Muốn thử, nhắn … ghi số điện thoại: tên bạn, làm được giờ nào, từng làm gì. Ai nhắn cũng được trả lời trong 3 ngày.", ...(f.date ? [`Nhận tin nhắn tới ${f.date}.`] : []), "Không thu tiền hồ sơ, đồng phục hay đặt cọc."],
          ["Every day: … 3 things.", "Hours: … shifts and days off.", `Pay: ${pay}, paid on … day.`, "Place: … address.", "You need: … 2 musts. We teach you the rest.", "Interested? Send … phone or email: your name, when you can work, what you have done. Everyone gets an answer within 3 days.", ...(f.date ? [`Please write by ${f.date}.`] : []), "We never ask for money for an application, a uniform or a deposit."])) },
      { id: "score", who: "analyse", file: t("cham-diem.csv", "score.csv"), title: t("Bảng chấm phỏng vấn", "Interview score sheet"), goal: t("Trọng số cộng lại đúng 100, tổng điểm tính lại vẫn khớp", "The weights add up to 100 and the totals are right when added again"),
        out: table(t("Chấm từ 1 đến 10 (điểm ví dụ)", "Marks from 1 to 10 (example marks)"), t(["Tiêu chí", "Trọng số", "Người A", "Người B"], ["What counts", "Weight", "Person A", "Person B"]), [...names.map((name, i) => [name, String(weights[i]), String(a[i]), String(b[i])]), right], t("Điểm × trọng số ÷ 10, rồi cộng lại. Hai người cùng phỏng vấn thì chấm riêng, xong mới so.", "Mark × weight ÷ 10, added up. If two of you interview, mark apart and compare afterwards.")),
        slip: [t(`Người A được ${n(one)}, ghi ${n(one - 10)} là chọn nhầm`, `Person A has ${n(one)}. With ${n(one - 10)} the wrong one wins`), [right[0], "100", n(one - 10), right[3]], right] },
      { id: "talk", who: "make2", file: t("cau-hoi.md", "questions.md"), title: t("Câu hỏi phỏng vấn", "Interview questions"), goal: t("6 câu giống nhau cho mọi người và 1 việc làm thử", "The same 6 questions for everybody and 1 task to try"),
        out: text(t("Hỏi ai cũng như nhau", "Ask everybody the same"), ...t(["1. Kể một ngày làm việc gần đây nhất của bạn.", "2. Lần gần nhất bạn làm sai, bạn đã sửa thế nào?", "3. Khách nổi nóng thì bạn nói câu gì đầu tiên?", "4. Việc nào bạn không thích làm?", "5. Bạn làm được những giờ nào, từ ngày nào?", "6. Bạn muốn hỏi tôi điều gì?", "Làm thử 20 phút: một việc thật, nhỏ, ai cũng làm giống nhau. Làm thử lâu hơn thì trả tiền.", "Không hỏi chuyện chồng con, tôn giáo, sức khỏe riêng. Chúng không cho biết ai làm được việc."],
          ["1. Tell me about your last working day.", "2. What was your last mistake, and how did you put it right?", "3. A customer is angry. What do you say first?", "4. Which tasks do you not enjoy?", "5. Which hours can you work, and from when?", "6. What would you like to ask me?", "A 20 minute try-out: one small real task, the same for all. Anything longer is paid.", "Do not ask about family plans, religion or private health. They do not tell you who can do the job."])) },
    ],
    assumed: [role === t("nhân viên", "staff") ? t("Chưa rõ vị trí nên ghi chung", "You did not name the role, so this is general") : t(`Vị trí: ${post}`, `The role: ${post}`), f.money ? "" : t("Chưa có mức lương nên để trống", "No pay given, so it is left open")],
    summary: p(t("Ghi rõ việc và lương, đăng tin, hỏi ai cũng cùng 6 câu rồi chấm bằng một bảng.", "Write down the work and the pay, post it, ask everybody the same 6 questions and mark them on one sheet."), t("Tin ghi rõ lương và giờ làm thì đỡ mất công trả lời người không hợp.", "A post with the pay and hours saves you from talking to people it does not suit.")),
    todo: [t("Điền việc, giờ làm và lương trong tin.", "Fill in the work, hours and pay."), t("Hợp đồng, thử việc, bảo hiểm: hỏi kế toán hoặc cơ quan lao động ở chỗ bạn, đừng dựa vào bản này.", "For the contract, a trial period and insurance, ask an accountant or your labour office. Do not rely on this."), t("Điểm của người A và B chỉ là ví dụ.", "The marks for A and B are only an example.")],
  };
}

function read(k: Kit): Built {
  const { f, t, n, p } = k;
  const found = /(\d{1,3}) (?:cuon|quyen|dau sach|sach|(?:\w+ )?books?)\b/.exec(f.text);
  const books = Math.min(200, Math.max(1, Number(found?.[1] ?? 6) || 6));
  const year = /\b(?:mot nam|1 nam|nam nay|nam moi|trong nam|a year|one year|this year|1 year)\b/.test(f.text);
  const months = Number(/(?<![\d.,])(\d{1,2}) ?(?:thang|months?)\b/.exec(f.text)?.[1] ?? 0);
  const days = months ? months * 30 : f.weeks ? f.weeks * 7 : f.days ? Math.max(7, f.days) : year ? 364 : 84;
  const pages = books * 240;
  const daily = Math.ceil(pages / days);
  const weeks = Math.ceil(days / 7);
  const step = Math.ceil(weeks / 12);
  const stops = Array.from({ length: Math.ceil(weeks / step) }, (_, i) => Math.min(weeks, (i + 1) * step));
  const right = [t("Tất cả", "In all"), `${n(books)} × 240`, t(`${n(pages)} trang`, `${n(pages)} pages`)];
  const shown = Math.min(books, 24);
  return {
    parts: [
      { id: "list", who: "gather", file: t("sach.csv", "books.csv"), title: t("Chọn sách", "Choose the books"), goal: t(`Đủ chỗ cho ${n(books)} cuốn, cuốn nào cũng có ô ghi vì sao đọc`, `Room for ${n(books)} ${books === 1 ? "book" : "books"}, each with a reason to read it`),
        out: table(t(`${n(books)} cuốn`, `${n(books)} ${books === 1 ? "book" : "books"}`), t(["#", "Tên sách", "Số trang", "Vì sao đọc"], ["#", "Title", "Pages", "Why this one"]), [...Array.from({ length: shown }, (_, i) => [String(i + 1), "…", "…", "…"]), ...(books > shown ? [[`${shown + 1}–${n(books)}`, t("chép thêm dòng", "copy the row"), "", ""]] : [])], t("Cuốn mỏng và dễ đọc để lên đầu. Đọc thử 10 trang ở hiệu sách hoặc thư viện trước khi mua.", "Put a short, easy one first. Read 10 pages in a shop or library before you buy.")) },
      { id: "pace", who: "analyse", file: t("moi-ngay.csv", "each-day.csv"), title: t("Mỗi ngày mấy trang", "Pages a day"), goal: t(`${n(books)} cuốn trong ${n(days)} ngày, phép nào tính lại cũng đúng`, `${n(books)} ${books === 1 ? "book" : "books"} in ${n(days)} days, every sum right when done again`),
        out: table(t("Tính ngược từ ngày xong", "Counted back from the end"), t(["Cần biết", "Cách tính", "Ra"], ["To find", "How", "Result"]), [[t("Một cuốn", "One book"), t("lấy 240 trang làm ví dụ", "240 pages, as an example"), t("240 trang", "240 pages")], right, [t("Mỗi ngày", "A day"), `${n(pages)} ÷ ${n(days)}`, t(`${n(daily)} trang`, `${n(daily)} ${daily === 1 ? "page" : "pages"}`)], [t("Mất", "Takes"), t(`${n(daily)} × 2 phút`, `${n(daily)} × 2 minutes`), t(`${n(daily * 2)} phút`, `${n(daily * 2)} minutes`)]], t("Bấm giờ đọc 5 trang để biết tốc độ của mình, rồi thay số 2 phút.", "Time yourself on 5 pages and replace the 2 minutes.")),
        slip: [t(`${n(books)} cuốn, mỗi cuốn 240 trang là ${n(pages)}, không phải ${n(pages + 240)}`, `${n(books)} × 240 is ${n(pages)}, not ${n(pages + 240)}`), [right[0], right[1], t(`${n(pages + 240)} trang`, `${n(pages + 240)} pages`)], right] },
      { id: "weeks", who: "make1", needs: ["pace"], file: t("theo-doi.csv", "tracker.csv"), title: t("Bảng theo dõi", "The tracker"), goal: t(`${n(stops.length)} mốc, mốc cuối là trang ${n(pages)}`, `${n(stops.length)} ${stops.length === 1 ? "stop, at" : "stops, the last at"} page ${n(pages)}`),
        out: table(t("Đọc tới đâu", "How far you are"), t(["Hết tuần", "Tới trang", "Đã đọc tới"], ["End of week", "Page", "I am at"]), stops.map((week) => [n(week), n(Math.min(pages, daily * 7 * week)), "…"]), t("Trễ một tuần thì đọc tiếp, đừng bù gấp đôi. Trễ ba tuần thì bớt một cuốn.", "A week behind? Just go on. Three weeks behind? Drop one book.")) },
      { id: "note", who: "make2", file: t("ghi-lai.md", "notes.md"), title: t("Ghi lại sau mỗi cuốn", "A note for each book"), goal: t("4 dòng cho mỗi cuốn và 3 mẹo để đọc đều", "4 lines for each book and 3 ways to keep going"),
        out: text(t("Bốn dòng là đủ nhớ", "Four lines are enough"), ...t(["Tên sách, ngày đọc xong: …", "Một điều đáng nhớ nhất: …", "Một câu muốn chép lại, trang mấy: …", "Mình sẽ làm khác đi điều gì: …", "Để đọc đều:", "• Đọc vào cùng một lúc mỗi ngày, ví dụ trước khi ngủ, điện thoại để phòng khác.", "• Luôn có một cuốn trong túi.", "• Đọc 50 trang vẫn không thích thì bỏ, lấy cuốn khác."],
          ["Title, date finished: …", "The one thing to remember: …", "A sentence to keep, and its page: …", "What I will do differently: …", "To keep going:", "• Read at the same time every day, such as before bed, with the phone in another room.", "• Always have a book in your bag.", "• Still not enjoying it after 50 pages? Put it down and take another."])) },
    ],
    assumed: [found ? "" : t("Chưa rõ mấy cuốn nên tính 6", "You did not say how many, so this is for 6"), t(`Đọc trong ${n(days)} ngày`, `You have ${n(days)} days`), t("Mỗi cuốn khoảng 240 trang", "A book has about 240 pages")],
    summary: p(t(`${n(books)} cuốn trong ${n(days)} ngày là khoảng ${n(daily)} trang mỗi ngày, chừng ${n(daily * 2)} phút.`, `${n(books)} ${books === 1 ? "book" : "books"} in ${n(days)} days is about ${n(daily)} ${daily === 1 ? "page" : "pages"} a day, some ${n(daily * 2)} minutes.`), daily > 60 ? t("Vậy là quá nhiều cho phần lớn người đi làm. Bớt sách hoặc cho thêm thời gian.", "That is too much for most people with a job. Take fewer books or more time.") : ""),
    todo: [t("Tự chọn sách rồi điền số trang thật. Ở đây không bịa tên sách nào.", "Choose the books and put in their real pages. No titles are made up here."), t("Bấm giờ 5 trang để biết tốc độ của bạn.", "Time yourself on 5 pages.")],
  };
}

function sell(k: Kit): Built {
  const { f, t, m, p } = k;
  const goal = f.money?.value ?? 0;
  // One bike has a price. A house full of things has a sum you hope for.
  const things = [...new Set([...f.text.matchAll(new RegExp(PRODUCT, "g"))].map((hit) => f.raw.slice(hit.index, hit.index + hit[0].length)))].slice(0, 8);
  const item = things.length === 1 && !/\bthu (?:ve|duoc)?|\btong\b|\bin all\b/.test(f.text) ? things[0] : "";
  const price = item && goal ? m(goal) : "";
  const right = t(["Giá đăng", "Giá ở giữa, thêm 10%", "1.210.000 đ"], ["Price to post", "The middle one plus 10%", "$121"]);
  return {
    parts: [
      { id: "list", who: "gather", file: t("do-can-ban.csv", "things-to-sell.csv"), title: t("Bán những gì", "What to sell"), goal: t("8 dòng, món nào cũng ghi rõ chỗ hỏng", "8 lines, and each says what is wrong with it"),
        out: table(t("Gom lại một chỗ, chụp ảnh", "Bring it together, take photos"), t(["Món", "Mua năm nào", "Trầy, hỏng gì", "Có ảnh?"], ["Thing", "Bought in", "Scratches, faults", "Photos?"]), Array.from({ length: 8 }, (_, i) => [things[i] ?? "…", "…", "…", "…"]), t("Món nào bán không đáng công thì cho hoặc tặng nơi nhận đồ cũ.", "Not worth the effort? Give it away or to a charity shop.")) },
      { id: "price", who: "analyse", needs: ["list"], file: t("dinh-gia.csv", "pricing.csv"), title: t("Bán giá nào", "What to ask"), goal: t("Ra được 3 giá từ 3 tin đang bán, tính lại vẫn đúng", "3 prices from 3 ads, right when worked out again"),
        out: table(t("Làm vậy với từng món (số ví dụ)", "Do this for each thing (example numbers)"), t(["Giá", "Cách tính", "Ra"], ["Price", "How", "Result"]), t([["Giá người khác đăng", "Tìm 3 tin cùng loại, cùng tình trạng", "1.000.000 đ, 1.100.000 đ, 1.300.000 đ"], ["Giá ở giữa", "Bỏ tin cao nhất và thấp nhất", "1.100.000 đ"], right, ["Thấp nhất chịu bán", "Giá ở giữa, bớt 10%", "990.000 đ"]], [["What others ask", "Find 3 ads for the same thing in the same state", "$100, $110, $130"], ["The middle one", "Leave out the highest and the lowest", "$110"], right, ["Lowest you accept", "The middle one less 10%", "$99"]]), t("Giá đăng cao hơn một chút để có chỗ cho người ta trả giá. Giá thấp nhất chỉ mình biết.", "Ask a little more, so there is room to haggle. Keep the lowest price to yourself.")),
        slip: [t("10% của giá ở giữa không lớn vậy. Tính lại", "10% of the middle price is not that much. Work it out again"), t(["Giá đăng", "Giá ở giữa, thêm 10%", "1.430.000 đ"], ["Price to post", "The middle one plus 10%", "$143"]), right] },
      { id: "ad", who: "make1", file: t("tin-ban.md", "the-ad.md"), title: t("Tin đăng bán", "The ad"), goal: t("Đủ 6 điều, chỗ hỏng ghi thật", "All 6 things, with the faults told honestly"),
        out: text(t(`Bán ${item || "… ghi tên món"}, … ghi tình trạng`, `For sale: ${item || "… what"}, … condition`), ...t(["Mua: … ghi năm, nơi mua.", "Tình trạng: chạy tốt ở … Trầy, hỏng ở … ", "Kích thước, đời máy: …", "Có kèm: … hộp, sạc, giấy bảo hành.", `Giá: ${price || "… ghi giá"}, trả giá nhẹ được.`, "Xem hàng ở: … ghi khu vực, buổi nào.", "Ảnh cần chụp: cả món, mặt sau, chỗ hỏng, tem hoặc số máy. Chụp ban ngày, nền trống."],
          ["Bought: … year and shop.", "Condition: works well for … Marks or faults: …", "Size or model: …", "Comes with: … box, charger, warranty card.", `Price: ${price || "… yours"}, small offers welcome.`, "See it in: … area and times.", "Photos to take: the whole thing, the back, the faults, the label. By daylight, on an empty background."]).map((line) => line.trim())) },
      { id: "talk", who: "make2", file: t("tra-loi-nguoi-mua.md", "answers-for-buyers.md"), title: t("Trả lời người mua", "Answers for buyers"), goal: t("4 câu trả lời sẵn và 4 điều để không bị lừa", "4 answers ready and 4 ways not to be cheated"),
        out: text(t("Nói gì, giữ gì", "What to say, what to watch"), ...t(["Còn không? “Còn ạ. Bạn qua xem lúc … được không?”", "Trả quá thấp: “Mình chưa bán giá đó được. Bạn lấy hôm nay thì mình để … ”", "Đòi giữ hàng: “Mình giữ cho người tới trước. Bạn hẹn được giờ nào?”", "Hỏi chỗ hỏng: “Có … Mình gửi ảnh gần cho bạn xem.”", "Để không bị lừa:", "□ Hẹn chỗ đông người, ban ngày. Món lớn thì có người nhà ở cùng.", "□ Tiền vào tài khoản mình rồi mới đưa hàng. Ảnh chụp chuyển khoản không tính.", "□ Không bấm link “nhận tiền”, không đưa mã OTP cho ai.", "□ Máy tính, điện thoại: chép dữ liệu ra, đăng xuất, xóa sạch trước khi bán."],
          ["Still there? “Yes. Can you come and see it at …?”", "Far too low: “I cannot do that. If you take it today, it is …”", "Hold it for me: “It goes to whoever comes first. When can you come?”", "About the faults: “There is … I will send you a close photo.”", "So nobody cheats you:", "□ Meet in a busy place by day. For big things at home, have someone with you.", "□ Hand it over once the money is in your account. A screenshot of a payment does not count.", "□ Do not open links “to get your money”, and give nobody a code.", "□ Computers and phones: copy your data, sign out and erase them first."]).map((line) => line.trim())) },
    ],
    assumed: [t("Bán cho người lạ qua mạng hoặc ở khu nhà mình", "You sell to strangers online or near home"), price ? t(`${price} là giá muốn đăng. So với 3 tin cùng loại rồi chỉnh`, `${price} is the price you want to post. Compare 3 similar ads, then adjust`) : goal ? t(`${m(goal)} là số muốn thu về, còn tùy món có gì`, `${m(goal)} is what you hope to get. It depends on what you have`) : ""],
    summary: p(t("Gom đồ và chụp ảnh, xem 3 tin cùng loại để định giá, rồi đăng tin ghi thật chỗ hỏng.", "Bring the things together and take photos, look at 3 similar ads for the price, then post an ad that tells the faults."), t("Thấy tiền trong tài khoản rồi mới đưa hàng.", "Hand things over only when the money is in your account.")),
    todo: [t("Tìm giá thật của từng món. Số trong bảng định giá chỉ là ví dụ.", "Look up real prices for each thing. The numbers in the pricing sheet are only an example."), t("Điền chỗ trống trong tin rồi mới đăng.", "Fill in the gaps before you post.")],
  };
}
export const OFFICE = { letter, quotes, school, hire, read, sell };
