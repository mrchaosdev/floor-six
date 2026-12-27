import type { Lang, ScriptedJob } from "../jobs";
import { readFacts, short } from "./facts";
import { describe, kitOf, table, text, toTasks, type Kit, type Piece } from "./kit";

/** The second part depends on what they want to do: write, choose, build, find out what is wrong, or anything else. */
function draft({ f, t }: Kit, what: string): Pick<Piece, "file" | "title" | "goal" | "out"> {
  if (/\b(viet|soan|bai tho|bai hat|truyen|kich ban|loi chuc|thu|dich|write|poem|song|story|speech|letter|email|article|script|lyrics|translate)\b/.test(f.text)) return {
    file: t("khung-bai.md", "draft.md"), title: t("Khung bài viết", "Skeleton of the text"), goal: t("Đủ 5 đoạn, đoạn nào cũng biết phải nói gì", "5 paragraphs, each with one thing to say"),
    out: text(what, ...t(["Người đọc là … . Đọc xong, tôi muốn họ … .", "Mở bằng một cảnh, một câu hỏi hoặc một con số thật: … .", "Điều chính, nói trong một câu: … .", "Hai chi tiết chỉ mình tôi biết: … và … .", "Kết: nhắc lại điều chính bằng chữ khác: … .", "Viết nhanh trong 15 phút không dừng, rồi mới sửa. Đọc to lên, chỗ nào vấp thì cắt."],
      ["The reader is … . Afterwards I want them to … .", "Open with a moment, a question or a real number: … .", "The main thing, in one sentence: … .", "Two details only I know: … and … .", "End by saying the main thing in other words: … .", "Write for 15 minutes without stopping, then edit. Read it aloud and cut whatever trips you up."])) };
  if (/\b(chon|nen|so sanh|quyet dinh|hay la|mua|choose|pick|which|should i|decide|compare|buy|better)\b/.test(f.text)) return {
    file: t("so-sanh.csv", "compare.csv"), title: t("Bảng so các lựa chọn", "Compare the choices"), goal: t("3 lựa chọn, chấm theo cùng 5 điều", "3 choices, judged on the same 5 things"),
    out: table(what, t(["Điều quan trọng", "Cách 1: …", "Cách 2: …", "Để nguyên"], ["What matters", "Choice 1: …", "Choice 2: …", "Do nothing"]), t(["Được gì?", "Tốn bao nhiêu tiền, thời gian?", "Tệ nhất thì sao?", "Đổi ý có được không?", "Một năm nữa nhìn lại thì thấy sao?"], ["What do I gain?", "What does it cost in money and time?", "What is the worst case?", "Can I undo it?", "How will I see it in a year?"]).map((one) => [one, "…", "…", "…"]), t("Điền cả cột “Để nguyên”. Nhiều khi đó là câu trả lời.", "Fill in “Do nothing” too. Sometimes that is the answer.")) };
  if (/\b(app|ung dung|phan mem|game|tool|bot|code|lap trinh|script|software|program|build|automate|tu dong)\b/.test(f.text) && !/\b(bug|loi|error|fix)\b/.test(f.text)) return {
    file: t("ban-dau-tien.csv", "first-version.csv"), title: t("Bản đầu tiên gồm gì", "What the first version does"), goal: t("Đúng 3 việc phải có, việc nào cũng thử được", "Exactly 3 must-haves, each one testable"),
    out: table(what, t(["Người dùng làm được gì", "Bản nào", "Thử bằng cách"], ["What a user can do", "When", "How to test it"]), t([["… việc chính, từ đầu đến cuối", "Bản 1", "Đưa một người chưa biết gì làm thử"], ["… xem lại thứ đã làm", "Bản 1", "Tắt đi mở lại, vẫn còn"], ["… sửa hoặc xóa khi nhầm", "Bản 1", "Cố tình làm sai rồi sửa"], ["… chia sẻ, thông báo", "Để sau", "…"], ["… đăng nhập, nhiều người dùng", "Để sau", "…"]], [["… the main thing, start to end", "Version 1", "Let a newcomer try it"], ["… see what they did before", "Version 1", "Close and open it again"], ["… fix or delete a mistake", "Version 1", "Make one on purpose"], ["… share, get notified", "Later", "…"], ["… sign in, several users", "Later", "…"]])) };
  if (/\b(loi|bug|error|sua|hong|fix|broken|why|vi sao|tai sao|repair|crash|problem|van de)\b/.test(f.text)) return {
    file: t("nguyen-nhan.csv", "causes.csv"), title: t("Thử từng nguyên nhân", "Rule out one cause at a time"), goal: t("5 phép thử, mỗi lần chỉ đổi một thứ", "5 tests, changing one thing each time"),
    out: table(what, t(["Thử gì", "Nếu đúng thì thấy", "Thấy gì"], ["Test", "If this is it, you see", "What you saw"]), t([["Làm lại đúng các bước cũ", "Lỗi lặp lại y như trước", "…"], ["Lần cuối còn chạy là khi nào?", "Có thứ vừa đổi ngay sau đó: …", "…"], ["Bỏ thứ vừa đổi", "Hết lỗi", "…"], ["Thử ở chỗ khác, máy khác", "Chỉ hỏng ở một nơi", "…"], ["Thử bản đơn giản nhất", "Bản đơn giản vẫn chạy", "…"]], [["Repeat the same steps", "It fails the same way", "…"], ["When did it last work?", "Something changed right after: …", "…"], ["Undo that change", "It works again", "…"], ["Try another place or machine", "It fails in one place only", "…"], ["Try the simplest version", "The simple one works", "…"]])) };
  return {
    file: t("mot-trang.md", "one-page.md"), title: t("Bản nháp một trang", "One-page draft"), goal: t("Đủ 5 dòng, người ngoài đọc cũng hiểu sẽ làm gì", "5 lines a stranger would understand"),
    out: text(what, ...t(["Làm xong, tôi sẽ có … trong tay.", "Việc này dành cho … , vì hiện giờ họ đang … .", "Tôi sẽ làm bằng cách … , không làm … .", "Tôi biết là được khi … (điều đếm được hoặc nhìn thấy được).", "Bước đầu tiên, làm ngay hôm nay trong 30 phút: … ."], ["When it is done I will have … .", "It is for … , because right now they … .", "I will do it by … , and I will not … .", "I know it worked when … (something you can count or see).", "First step, today, 30 minutes: … ."])) };
}

/** For a request nobody prepared for: the split that nearly always works, with paper to fill in made from their own words. */
export function generalJob(ask: string, lang: Lang): ScriptedJob & { lang: Lang } {
  const kit = kitOf(readFacts(ask, lang));
  const { f, t, m, s, p } = kit;
  const what = short(ask, 70);
  const until = f.date ?? (f.weeks ? s(f.weeks, "tuần", "week") : f.days ? s(f.days, "ngày", "day") : "…");
  const right = t(["3. Làm bản nháp đầu tiên", "Có thứ để đưa người khác xem", "… một tên"], ["3. Make the first draft", "There is something to show", "… one name"]);
  const parts: Piece[] = [
    { id: "facts", who: "gather", file: t("can-biet.csv", "facts.csv"), title: t("Những điều phải biết trước", "What to know first"), goal: t("6 câu, câu nào chưa biết thì có sẵn cách tạm tính", "6 questions, each with a stand-in until you know"),
      out: table(what, t(["Câu hỏi", "Trả lời", "Chưa biết thì tạm coi là"], ["Question", "Answer", "Until you know, assume"]), t([
        ["Làm xong thì có gì trong tay?", "…", "Một bản nháp dùng thử được"], ["Cho ai, mấy người?", f.people ? s(f.people, "người", "") : "…", "Cho chính bạn"], ["Khi nào phải xong?", until, "Hai tuần nữa"], ["Chi tối đa bao nhiêu?", f.money ? m(f.money.value) : "…", "Không tốn tiền, dùng thứ có sẵn"], ["Đã có sẵn gì rồi?", "…", "Chưa có gì"], ["Việc gì chắc chắn không làm?", "…", "Việc không giúp trả lời câu đầu"],
      ], [
        ["What will you have at the end?", "…", "A draft someone can try"], ["For whom, how many?", f.people ? String(kit.n(f.people)) : "…", "For yourself"], ["When must it be done?", until, "In two weeks"], ["What may it cost?", f.money ? m(f.money.value) : "…", "Nothing, use what you have"], ["What is there already?", "…", "Nothing yet"], ["What will you not do?", "…", "Anything that does not help the first line"],
      ])) },
    { id: "draft", who: "make1", ...draft(kit, what) },
    { id: "steps", who: "make2", file: t("cac-buoc.csv", "steps.csv"), title: t("Sáu bước", "Six steps"), goal: t("Đủ 6 bước, bước nào cũng có chỗ cho đúng một tên", "6 steps, each with room for exactly one name"),
      out: table(f.date ? t(`Từ giờ tới ${f.date}`, `From now until ${f.date}`) : until === "…" ? t("Từ giờ tới lúc xong", "From now until it is done") : t(`Trong ${until}`, `In ${until}`), t(["Bước", "Xong khi", "Ai lo"], ["Step", "Done when", "Who"]), [
        ...t([["1. Trả lời 6 câu trong can-biet.csv", "Không còn câu nào bỏ trống", "… một tên"], ["2. Xem 2 người đã làm việc tương tự", "Ghi được 1 điều nên theo, 1 điều nên tránh", "… một tên"]], [["1. Answer the 6 questions in facts.csv", "No empty answers", "… one name"], ["2. Look at 2 people who did this", "1 thing to copy, 1 to avoid", "… one name"]]), right,
        ...t([["4. Đưa cho 1 người ngoài xem", "Họ kể lại đúng ý", "… một tên"], ["5. Sửa 3 chỗ quan trọng nhất", "Người đó xem lại, gật đầu", "… một tên"], ["6. So với câu 1, rồi giao", "Đúng thứ đã hứa", "… một tên"]], [["4. Show it to 1 outsider", "They can say what it is", "… one name"], ["5. Fix the 3 biggest problems", "The same person agrees", "… one name"], ["6. Compare with question 1, hand it over", "It is what you promised", "… one name"]]),
      ]),
      slip: [t("Ghi “mọi người” thì không ai làm. Ghi một tên", "“Everybody” means nobody. Put one name"), [right[0], right[1], t("Mọi người", "Everybody")], right] },
    { id: "risks", who: "analyse", needs: ["facts"], file: t("de-hong.csv", "risks.csv"), title: t("Chỗ nào dễ hỏng", "What could go wrong"), goal: t("4 điều, điều nào cũng có dấu hiệu sớm và việc làm ngay", "4 risks, each with an early sign and a first move"),
      out: table(t("Lo trước cho đỡ vội", "Better now than later"), t(["Dễ hỏng ở", "Dấu hiệu sớm", "Làm ngay"], ["Risk", "Early sign", "First move"]), t([
        ["Trễ hẹn", "Qua nửa thời gian mà chưa có bản nháp", "Bớt việc, giữ ngày"], [f.money ? `Quá ${m(f.money.value)}` : "Tốn hơn dự tính", "Đã tiêu một nửa mà chưa tới bước 4", "Dừng mua, dùng thứ có sẵn"], ["Làm xong mà không đúng ý", "Người nhận hỏi “cái này để làm gì?”", "Hỏi lại câu 1, cho xem bản nháp"], ["Kẹt vì chờ một người", "Hai ngày chưa trả lời", "Gọi điện, hẹn giờ, có người thay"],
      ], [
        ["Late", "Half the time is gone and there is no draft", "Do less, keep the date"], [f.money ? `More than ${m(f.money.value)}` : "Costs more than planned", "Half is spent before step 4", "Stop buying, use what you have"], ["Not what was wanted", "They ask “what is this for?”", "Go back to question 1, show the draft"], ["Stuck waiting for one person", "Two days without an answer", "Call, set a time, find a stand-in"],
      ])) },
  ];
  return {
    ask, lang, plan: describe(parts, lang === "vi"), tasks: toTasks(parts, lang),
    assumed: [t("Chỗ nào chưa biết thì để trống, không đoán", "What is not known stays blank. Nobody guesses")],
    final: { type: "final", title: short(ask, 90),
      summary: p(t("Bốn tờ bên dưới điền là dùng được, theo thứ tự: 6 câu phải biết, bản nháp, các bước, rồi những chỗ dễ hỏng.", "Fill in the four sheets below in this order: the 6 questions, the draft, the steps, then what could go wrong."), t("Chỉ có 30 phút thì trả lời 6 câu đầu và làm bước 1. Nhiều việc bị kẹt chỉ vì chưa ai hỏi mấy câu này.", "Only 30 minutes? Answer the 6 questions. Many jobs get stuck because nobody did.")),
      review: [t("Điền câu đầu tiên trong can-biet.csv trước, mọi phần khác dựa vào nó.", "Fill in the first line of facts.csv first. Everything else rests on it."), t("Ghi tên thật vào từng bước, kể cả khi tên nào cũng là bạn.", "Put a real name on every step, even if they are all yours.")] },
  };
}
