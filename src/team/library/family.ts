import { purse, shareMoney, table, type Built, type Kit } from "./kit";

function baby(k: Kit): Built {
  const { f, t, n, m, at, p } = k;
  const total = purse(f, 1);
  const shares = total ? shareMoney(total, [50, 25, 15, 10]) : null;
  const money = (i: number) => (shares ? m(shares[i]) : "…");
  const week = (weeks: number) => at(t(`Trước ${weeks} tuần`, `${weeks} weeks before`), -7 * weeks);
  const pack = [week(4), t("Soạn xong giỏ đồ, để gần cửa", "The bag is packed and stands by the door"), "…"];
  return {
    parts: [
      { id: "ask", who: "gather", file: t("hoi-noi-sinh.csv", "ask-the-hospital.csv"), title: t("Hỏi nơi sinh", "Ask the hospital"), goal: t("6 câu, câu nào cũng có ô ghi trả lời", "6 questions, each with room for the answer"),
        out: table(t("Gọi hỏi trước, ghi lại ngay", "Call ahead and write it down"), t(["Câu hỏi", "Trả lời", "Để làm gì"], ["Question", "Answer", "Why"]), t([
          ["Hết bao nhiêu, gồm những gì?", "…", "Chia tiền cho đúng"], ["Bảo hiểm trả phần nào?", "…", "Biết phần mình phải trả"], ["Nơi sinh phát đồ gì, mình mang gì?", "…", "Khỏi mua thừa"], ["Cần giấy tờ nào lúc vào?", "…", "Để sẵn trong giỏ"], ["Ai được ở cùng, mấy người?", "…", "Xếp người đi cùng"], ["Nửa đêm thì gọi số nào, vào cửa nào?", "…", "Khỏi tìm lúc gấp"],
        ], [
          ["What does it cost, and what is included?", "…", "To divide the money"], ["What does my insurance pay?", "…", "To know your share"], ["What do you hand out, what do we bring?", "…", "So you do not buy it twice"], ["Which papers do you need?", "…", "To have them in the bag"], ["Who may stay, and how many?", "…", "To agree who comes along"], ["At night, which number and which door?", "…", "So nobody searches in a hurry"],
        ])) },
      { id: "bag", who: "make1", file: t("gio-do.csv", "the-bag.csv"), title: t("Giỏ đồ đi sinh", "The bag for the hospital"), goal: t("Có đồ cho mẹ, cho bé và cho người đi cùng", "Things for the mother, the baby and whoever comes along"),
        out: table(t("Soạn xong món nào đánh dấu món đó", "Tick what is packed"), t(["Cho ai", "Món đồ", "Xong?"], ["For whom", "What", "Packed?"]), t([
          ["Mẹ", "Giấy tờ tùy thân, bảo hiểm, sổ khám", "…"], ["Mẹ", "Quần áo rộng, dép, khăn, đồ vệ sinh cá nhân", "…"], ["Mẹ", "Điện thoại, dây sạc dài", "…"], ["Bé", "Quần áo, mũ, bao tay, tã, khăn mềm", "…"], ["Bé", "Chăn mỏng và chỗ nằm an toàn lúc đi xe về", "…"], ["Người đi cùng", "Nước, đồ ăn nhẹ, áo khoác, tiền lẻ", "…"],
        ], [
          ["Mother", "Identity card, insurance, medical notes", "…"], ["Mother", "Loose clothes, slippers, towel, toiletries", "…"], ["Mother", "Phone and a long charging cable", "…"], ["Baby", "Clothes, hat, mittens, nappies, soft cloths", "…"], ["Baby", "A light blanket and a safe seat for the ride home", "…"], ["Companion", "Water, snacks, a jacket, small change", "…"],
        ]), t("Nơi sinh phát sẵn món nào thì gạch món đó.", "Cross out whatever the hospital hands out.")) },
      { id: "money", who: "analyse", needs: ["ask"], file: t("tien.csv", "money.csv"), title: t("Chia tiền", "Where the money goes"), goal: total ? t(`4 khoản cộng lại đúng ${m(total)}`, `The 4 amounts add up to exactly ${m(total)}`) : t("4 khoản, khoản nào cũng có phần trăm", "4 amounts, each with its share"),
        out: table(total ? t(`Chia ${m(total)}`, `Dividing ${m(total)}`) : t("Chia theo phần trăm, điền tiền sau", "Shares first, fill in the money later"), t(["Khoản", "Phần", "Tiền"], ["For", "Share", "Money"]), [
          [t("Nơi sinh và đi lại", "Hospital and travel"), "50%", money(0)], [t("Đồ cho bé và mẹ", "Things for baby and mother"), "25%", money(1)], [t("Tháng đầu ở nhà", "The first month at home"), "15%", money(2)], [t("Để dành, không đụng tới", "Kept aside, not to be touched"), "10%", money(3)], [t("Tổng", "Total"), "100%", total ? m(total) : "…"],
        ], t("Đây là cách chia để bắt đầu. Có câu trả lời của nơi sinh thì sửa dòng đầu trước.", "A split to start with. When the hospital has answered, change the first line first.")) },
      { id: "weeks", who: "make2", file: t("theo-tuan.csv", "week-by-week.csv"), title: t("Việc theo từng mốc", "What to do when"), goal: t("7 mốc theo thứ tự, giỏ đồ xong trước 4 tuần", "7 moments in order, the bag ready 4 weeks before"),
        out: table(f.date ? t(`Dự sinh: ${f.date}`, `Due: ${f.date}`) : t("Tính từ ngày dự sinh", "Counted from the due date"), t(["Khi nào", "Làm gì", "Ai lo"], ["When", "What to do", "Who"]), [
          [week(12), t("Gọi hỏi nơi sinh, so 2 nơi nếu còn kịp", "Call the hospital, compare 2 if there is time"), "…"], [week(8), t("Mua đồ cho bé, hỏi mượn người quen trước", "Get what the baby needs, ask friends first"), "…"], [week(6), t("Nhờ sẵn 2 người: một người đi cùng, một người trông nhà", "Ask 2 people: one to come along, one to look after the home"), "…"], pack,
          [week(2), t("Đi thử đường tới nơi sinh, ghi số điện thoại ra giấy", "Try the way to the hospital, write the numbers on paper"), "…"], [at(t("Sau khi sinh 7 ngày", "7 days after"), 7), t("Hỏi nơi sinh về giấy chứng sinh và lịch tiêm", "Ask about the birth papers and the vaccinations"), "…"], [at(t("Sau khi sinh 30 ngày", "30 days after"), 30), t("Làm giấy khai sinh, báo bảo hiểm", "Register the birth, tell the insurance"), "…"],
        ]),
        slip: [t("Soạn giỏ đồ trước 1 tuần là trễ, bé có thể ra sớm. Phải xong trước 4 tuần", "Packing 1 week before is late, babies come early. It has to be ready 4 weeks before"), [at(t("Trước 1 tuần", "1 week before"), -7), ...pack.slice(1)], pack] },
    ],
    assumed: [f.date ? "" : t("Chưa có ngày dự sinh nên các mốc tính lùi từ ngày đó", "No due date given, so everything is counted back from it"), total ? t(`${m(total)} là cho mọi khoản, cả tháng đầu`, `${m(total)} has to cover everything, the first month too`) : t("Chưa có số tiền nên chỉ chia theo phần trăm", "No amount given, so this shows shares only"), f.people && f.people > 1 ? t(`Nhà có ${n(f.people)} người, mỗi người nhận một việc`, `${n(f.people)} people at home, each takes something on`) : ""],
    summary: p(t("Gọi hỏi nơi sinh trước, vì câu trả lời quyết định mua gì và để dành bao nhiêu. Giỏ đồ xong trước 4 tuần.", "Call the hospital first: the answers decide what to buy and how much to keep. Have the bag ready 4 weeks before."), t("Bản này chỉ lo đồ đạc, tiền và lịch. Mọi chuyện về sức khỏe thì hỏi bác sĩ hoặc nữ hộ sinh.", "This covers things, money and dates only. Ask your doctor or midwife about anything to do with health.")),
    todo: [t("Đau, ra máu, hay thấy khác thường thì tới nơi sinh ngay, đừng chờ tới lịch. Nguy cấp thì gọi 115.", "In pain, bleeding, or something feels wrong? Go to the hospital now, do not wait for a date here. In an emergency call your emergency number."), t("Điền câu trả lời của nơi sinh rồi sửa bảng tiền.", "Fill in what the hospital said, then change the money."), t("Ghi tên người lo cho từng mốc.", "Write a name next to every date.")],
  };
}
export const FAMILY = { baby };
