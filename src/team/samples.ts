import type { Final, Job, Lang, Scripted, ScriptedJob } from "./jobs";
import { generalJob } from "./library/general";
import { tongue } from "./library/facts";
import { kindOfAsk } from "./library/match";

export const JOBS: ScriptedJob[] = [
  {
    ask: "Open my bakery on Saturday", plan: "Four parts. {analyse} waits for {gather}, {make1} and {make2} can start now.",
    assumed: ["Doors open at 8 in the morning", "The shop is at 22 Sample Street"],
    final: { type: "final", title: "Ready for Saturday", summary: "Doors open at 8. The rush is from 9 to 11, so have most of the bread out by then.\n\nThe poster and the order page say the same day and the same time.", review: ["The count in street.md is for one Saturday. Is that a normal week?", "Prices in order.html come from menu.json. Are they still right?"] },
    tasks: [
      { id: "street", who: "gather", title: "The street on a Saturday", goal: "Every hour has a number and a source", doing: "Counting footfall", file: "street.md", type: "table", needs: [], seconds: 6, steps: ['search "footfall Sample Street"', "read council-count.csv", "open rival-bakery/hours", "write street.md"],
        output: { type: "table", title: "People passing by", columns: ["Hour", "People"], rows: [["8", "40"], ["9", "130"], ["10", "160"], ["11", "120"], ["12", "70"]], note: "Source: council-count.csv, rows 8 to 12." } },
      { id: "poster", who: "make1", title: "Window poster", goal: "Right day, right time, right address", doing: "Moving the bun left", file: "poster.svg", type: "poster", needs: [], seconds: 9, steps: ["read brand/colours.txt", "draw bun --size huge", "move bun --left 40", "write poster.svg"],
        output: { type: "poster", headline: "Bread from eight", lines: ["Saturday, 8 o’clock", "22 Sample Street"], picture: "bun", background: "#f2b33d" }, slip: { note: "It says Sunday", wrong: "Sunday, 8", right: "Saturday, 8" } },
      { id: "page", who: "make2", title: "Page to order ahead", goal: "You can place an order on a phone", doing: "Testing the form", file: "order.html", type: "page", needs: [], seconds: 8, steps: ["read menu.json", "write order.html", "run 40 test orders", "fix button on phones"],
        output: { type: "page", title: "Order for Saturday", intro: "Pick up from 8. Orders close at 6 pm on Friday.", items: [{ name: "Rye loaf", price: 6 }, { name: "Seeded bun", price: 2 }, { name: "Cinnamon knot", price: 3 }], button: "Place order", color: "#8a3b1c" } },
      { id: "rush", who: "analyse", title: "When it gets busy", goal: "Matches street.md, names the busy hours", doing: "Finding the rush", file: "rush.svg", type: "chart", needs: ["street"], seconds: 6, steps: ["read street.md", "compare hours", "draw 1 line", "write rush.svg"],
        output: { type: "chart", title: "The rush is from 9 to 11", labels: ["8", "9", "10", "11", "12"], series: [{ name: "People", values: [40, 130, 160, 120, 70] }], note: "People an hour. Four in five come between 9 and 11." } },
    ],
  },
  {
    ask: "Find out why sign-ups fell", plan: "Numbers and complaints first. Then {make1} and {make2}.",
    assumed: ["“Fell” means the last seven days", "A sign-up counts once the account exists"],
    final: { type: "final", title: "Why sign-ups fell", summary: "The release on the 4th hid the sign-up button behind the phone keyboard. Phone sign-ups went from 204 to 118. Desktop stayed level.\n\nMove the button back and watch the phone line for two days.", review: ["Was anything else released on the 4th? It is not in the data."] },
    tasks: [
      { id: "numbers", who: "gather", title: "Numbers by day", goal: "Every day has both numbers", doing: "Asking the database", file: "daily.csv", type: "table", needs: [], seconds: 6, steps: ["query signups --by day", "query signups --by device", "write daily.csv"],
        output: { type: "table", title: "Sign-ups a day", columns: ["Day", "Phone", "Desktop"], rows: [["2nd", "210", "94"], ["3rd", "204", "97"], ["4th", "118", "95"], ["5th", "112", "92"]], note: "Down on the 4th, on phones only." }, slip: { note: "Desktop did not fall. Look again", wrong: "on the 4th, everywhere", right: "on the 4th, on phones only" } },
      { id: "complaints", who: "analyse", title: "What people wrote", goal: "The reasons add up to 212", doing: "Reading 212 messages", file: "quotes.md", type: "table", needs: [], seconds: 8, steps: ["read inbox/212 messages", "group by reason", 'count "button"', "write quotes.md"],
        output: { type: "table", title: "212 messages", columns: ["Reason", "Messages"], rows: [["Button behind the keyboard", "57"], ["Code never came", "18"], ["Asked for a phone number", "11"], ["Something else", "126"]], note: "“I can see half a button and it is the wrong half.”" } },
      { id: "chart", who: "make1", title: "One chart", goal: "Same numbers as daily.csv", doing: "Deleting gridlines", file: "chart.svg", type: "chart", needs: ["numbers"], seconds: 6, steps: ["read daily.csv", "draw 2 lines", "delete gridlines", "write chart.svg"],
        output: { type: "chart", title: "Phones fell on the 4th", labels: ["1st", "2nd", "3rd", "4th", "5th", "6th"], series: [{ name: "Phone", values: [206, 210, 204, 118, 112, 115] }, { name: "Desktop", values: [96, 94, 97, 95, 92, 96] }], note: "Sign-ups a day" } },
      { id: "report", who: "make2", title: "One-page report", goal: "The cause is in the first line", doing: "Putting the answer first", file: "report.md", type: "text", needs: ["numbers", "complaints"], seconds: 7, steps: ["read daily.csv", "read quotes.md", "write report.md", "move answer to line 1"],
        output: { type: "text", title: "Move the button back", body: "The release on the 4th put the sign-up button behind the phone keyboard. Phone sign-ups went from 204 to 118 the same day. Desktop did not change.\n\n57 of 212 messages describe the same thing.\n\nMove the button back, then watch the phone line for two days." } },
    ],
  },
  {
    ask: "Move the team to a new office", plan: "{gather} finds three places. {analyse} works out what to unplug first.",
    assumed: ["32 people, one desk each", "The move is over one weekend"],
    final: { type: "final", title: "The move to Dock 5", summary: "Dock 5 has exactly 32 desks for $3,800 a month. Old Bank is cheaper, but wants 11 months’ notice.\n\nThe server goes off last on Friday at 18:00. Everyone starts there on Monday at 8:00.", review: ["The email names Dock 5. Send it only after the lease is signed."] },
    tasks: [
      { id: "places", who: "gather", title: "Three places to rent", goal: "Price, desks and notice for each", doing: "Reading leases", file: "places.md", type: "table", needs: [], seconds: 7, steps: ['search "office, 32 desks"', "read lease-a.pdf", "read lease-c.pdf --page 14", "write places.md"],
        output: { type: "table", title: "Three places", columns: ["Place", "A month", "Desks"], rows: [["Mill Yard", "$4,100", "36"], ["Dock 5", "$3,800", "32"], ["Old Bank", "$3,200", "40"]], note: "Old Bank wants 11 months’ notice. It is on page 14." } },
      { id: "cables", who: "analyse", title: "What gets unplugged", goal: "The server goes off last", doing: "Labelling cables", file: "unplug.csv", type: "table", needs: [], seconds: 7, steps: ["list devices", "check what must stay on", "write unplug.csv"],
        output: { type: "table", title: "Order to switch off", columns: ["When", "What"], rows: [["Thu 17:00", "Printers"], ["Fri 12:00", "Screens"], ["Fri 17:00", "Wi-Fi"], ["Fri 18:00", "The server, last"]], note: "Everything is back on by Monday, 8:00." } },
      { id: "desks", who: "make1", title: "Desk plan", goal: "32 desks, two quiet rooms", doing: "Moving a desk to the window", file: "desks.svg", type: "floor", needs: ["places"], seconds: 7, steps: ["read places.md", "draw 2 quiet rooms", "place desks", "write desks.svg"],
        output: { type: "floor", title: "Dock 5", desks: 32, rooms: ["Quiet room", "Quiet room"] }, slip: { note: "31 desks. We are 32", wrong: '"desks":31', right: '"desks":32' } },
      { id: "email", who: "make2", title: "Email to everyone", goal: "Says when, where and what to bring", doing: "Finding a kinder word", file: "email.txt", type: "text", needs: ["places"], seconds: 6, steps: ["read places.md", "write email.txt", "find a kinder word"],
        output: { type: "text", title: "We are moving to Dock 5", body: "Pack your desk by Friday at noon. Screens and cables are taken care of.\n\nCarry your own laptop. Plants travel by car, not in the van.\n\nMonday, 8:00, Dock 5. There will be coffee before there is Wi-Fi." } },
    ],
  },
];

const FEAST: ScriptedJob = {
  ask: "Mở tiệc khao cả làng", plan: "Dạ bốn mâm việc. {analyse} chờ {gather} đếm khách, {make1} với {make2} làm luôn ạ.",
  assumed: ["Tiệc vào rằm này, giờ Ngọ", "Ông trả tiền, không bắt làng góp"],
  final: { type: "final", title: "Rằm này khao cả làng", summary: "312 khách, 52 mâm, giờ Ngọ ngày rằm. Thịt hai con lợn là vừa, chưa phải động đến trâu.\n\nÁp phích và sổ đăng ký đã khớp ngày giờ.", review: ["{review} đòi một nắm xôi công soát sổ. Chưa ai dám duyệt chi.", "Lý trưởng đi một mình hay kéo cả họ? Sổ đinh không ghi."] },
  tasks: [
    { id: "khach", who: "gather", title: "Đếm khách trong làng", goal: "Có số người từng xóm, ghi rõ nguồn", doing: "Đếm cả trẻ con", file: "so-khach.md", type: "table", needs: [], seconds: 6, steps: ["doc so-dinh.txt", 'hoi "nhà bác Cả mấy người"', "dem tre-con --gap-doi", "ghi so-khach.md"],
      output: { type: "table", title: "Khách từng xóm", columns: ["Xóm", "Người"], rows: [["Đình", "96"], ["Chùa", "84"], ["Bến", "71"], ["Đồng", "61"]], note: "Nguồn: sổ đinh, trang 3. Tổng 312, chưa tính chó." } },
    { id: "apphich", who: "make1", title: "Áp phích dán cổng làng", goal: "Đúng ngày, đúng giờ, bà lão đọc được", doing: "Vẽ cái bánh to thêm", file: "ap-phich.svg", type: "poster", needs: [], seconds: 9, steps: ["mai muc-tau", "ve banh --to-nhat", "ke khung --do", "ghi ap-phich.svg"],
      output: { type: "poster", headline: "Phú Ông khao cả làng", lines: ["Rằm này, giờ Ngọ", "Sân đình, có bánh"], picture: "bun", background: "#d8432f" }, slip: { note: "Ghi giờ Tý, nửa đêm ai ăn", wrong: "giờ Tý", right: "giờ Ngọ" } },
    { id: "co", who: "make2", title: "Sổ đăng ký cỗ", goal: "Bấm là giữ được chỗ", doing: "Kẻ ô cho thẳng", file: "dang-ky-co.html", type: "page", needs: [], seconds: 8, steps: ["ke so --o-ly", "viet dang-ky-co.html", "thu 40 mam", "sua nut --to-hon"],
      output: { type: "page", title: "Giữ chỗ ăn cỗ", intro: "Chọn món, ông trả tiền. Ăn xong tự rửa bát.", items: [{ name: "Xôi gấc", price: 0 }, { name: "Giò lụa", price: 0 }, { name: "Canh măng", price: 0 }], button: "Giữ chỗ", color: "#7a2718" } },
    { id: "mam", who: "analyse", title: "Tính số mâm và số lợn", goal: "Khớp sổ khách, sáu người một mâm", doing: "Gảy bàn tính", file: "so-mam.svg", type: "chart", needs: ["khach"], seconds: 6, steps: ["doc so-khach.md", "gay ban-tinh", "chia 6-nguoi-1-mam", "ghi so-mam.svg"],
      output: { type: "chart", title: "Xóm Đình ăn khỏe nhất", labels: ["Đình", "Chùa", "Bến", "Đồng"], series: [{ name: "Khách", values: [96, 84, 71, 61] }], note: "312 khách, sáu người một mâm, là 52 mâm." } },
  ],
};

const SHIP: ScriptedJob = {
  ask: "Ship app trước 9 giờ sáng", plan: "Bốn task. {analyse} chờ log của {gather}, {make1} và {make2} code luôn.",
  assumed: ["9 giờ sáng nay, không phải sáng mai", "“Gần xong” nghĩa là chưa bắt đầu"],
  final: { type: "final", title: "Sẵn sàng demo lúc 9 giờ", summary: "Trang đăng ký chạy được. Lỗi đăng nhập là do token hết hạn sau 5 phút, đã khoanh đúng chỗ.\n\nPoster và trang demo cùng ghi 9 giờ sáng thứ Sáu.", review: ["Deploy vào thứ Sáu. Bạn chắc chưa?", "Test xanh hết. Vì mới có ba cái test."] },
  tasks: [
    { id: "log", who: "gather", title: "Đọc log lỗi đêm qua", goal: "Mỗi lỗi có số lần và giờ", doing: "Đọc 4.000 dòng log", file: "errors.md", type: "table", needs: [], seconds: 6, steps: ["tail prod.log", 'grep "ERROR"', "sort --by count", "write errors.md"],
      output: { type: "table", title: "Lỗi theo giờ", columns: ["Giờ", "Lỗi"], rows: [["0", "12"], ["1", "31"], ["2", "88"], ["3", "140"]], note: "Nguồn: prod.log. Hầu hết là “token expired”." } },
    { id: "poster", who: "make1", title: "Poster buổi demo", goal: "Đúng ngày, đúng giờ", doing: "Phóng to cái cốc", file: "poster.svg", type: "poster", needs: [], seconds: 9, steps: ["read brand.txt", "draw cup --size huge", "center div", "write poster.svg"],
      output: { type: "poster", headline: "Gần xong rồi", lines: ["Demo thứ Sáu, 9 giờ sáng", "Mang theo cà phê"], picture: "cup", background: "#f5c93b" }, slip: { note: "Ghi 9 giờ tối. Demo buổi sáng", wrong: "9 giờ tối", right: "9 giờ sáng" } },
    { id: "page", who: "make2", title: "Trang đăng ký dùng thử", goal: "Bấm được trên điện thoại", doing: "Sửa một dòng, hỏng hai dòng", file: "signup.html", type: "page", needs: [], seconds: 8, steps: ["read design.md", "write signup.html", "npm test", "fix button --again"],
      output: { type: "page", title: "Dùng thử ngay", intro: "Demo lúc 9 giờ sáng thứ Sáu.", items: [{ name: "Gói một mình", price: 0 }, { name: "Gói cả team", price: 9 }], button: "Đăng ký", color: "#2f55c4" } },
    { id: "why", who: "analyse", title: "Vì sao lỗi tăng", goal: "Khớp errors.md, chỉ ra một nguyên nhân", doing: "Nhìn chằm chằm biểu đồ", file: "why.svg", type: "chart", needs: ["log"], seconds: 6, steps: ["read errors.md", "compare hours", "blame cache", "write why.svg"],
      output: { type: "chart", title: "Càng khuya càng lỗi", labels: ["0h", "1h", "2h", "3h"], series: [{ name: "Lỗi", values: [12, 31, 88, 140] }], note: "Token hết hạn sau 5 phút, không ai gia hạn." } },
  ],
};

const BAKERY: ScriptedJob = {
  ask: "Khai trương tiệm bánh vào thứ Bảy", plan: "Bốn phần. {analyse} chờ {gather}, {make1} và {make2} làm được ngay.",
  assumed: ["Mở cửa lúc 8 giờ sáng", "Tiệm ở số 22 phố Mẫu"],
  final: { type: "final", title: "Sẵn sàng cho thứ Bảy", summary: "Mở cửa lúc 8 giờ. Đông nhất từ 9 đến 11 giờ, nên ra lò phần lớn bánh trước lúc đó.\n\nPoster và trang đặt trước ghi cùng ngày, cùng giờ.", review: ["Số người trong duong-pho.md chỉ đếm một thứ Bảy. Tuần đó có gì khác thường không?", "Giá trong dat-truoc.html lấy từ menu.json. Giá còn đúng không?"] },
  tasks: [
    { id: "pho", who: "gather", title: "Người qua lại sáng thứ Bảy", goal: "Giờ nào cũng có số người và nguồn", doing: "Đếm người đi qua", file: "duong-pho.md", type: "table", needs: [], seconds: 6, steps: ['search "lượng người phố Mẫu"', "read dem-nguoi.csv", "open tiem-doi-thu/gio-mo", "write duong-pho.md"],
      output: { type: "table", title: "Người đi qua tiệm", columns: ["Giờ", "Người"], rows: [["8", "40"], ["9", "130"], ["10", "160"], ["11", "120"], ["12", "70"]], note: "Nguồn: dem-nguoi.csv, dòng 8 đến 12." } },
    { id: "bangron", who: "make1", title: "Poster dán cửa kính", goal: "Đúng ngày, đúng giờ, đúng địa chỉ", doing: "Dịch cái bánh sang trái", file: "poster.svg", type: "poster", needs: [], seconds: 9, steps: ["read mau-sac.txt", "draw banh --size huge", "move banh --left 40", "write poster.svg"],
      output: { type: "poster", headline: "Bánh nóng từ tám giờ", lines: ["Thứ Bảy, 8 giờ sáng", "22 phố Mẫu"], picture: "bun", background: "#f2b33d" }, slip: { note: "Ghi nhầm thành Chủ nhật", wrong: "Chủ nhật, 8", right: "Thứ Bảy, 8" } },
    { id: "dattruoc", who: "make2", title: "Trang đặt bánh trước", goal: "Đặt được bánh trên điện thoại", doing: "Thử form đặt hàng", file: "dat-truoc.html", type: "page", needs: [], seconds: 8, steps: ["read menu.json", "write dat-truoc.html", "run 40 don-thu", "fix nut --dien-thoai"],
      output: { type: "page", title: "Đặt bánh cho thứ Bảy", intro: "Nhận bánh từ 8 giờ. Chốt đơn lúc 6 giờ chiều thứ Sáu.", items: [{ name: "Bánh mì đen", price: 45000 }, { name: "Bánh mè", price: 15000 }, { name: "Bánh quế", price: 20000 }], button: "Đặt bánh", color: "#8a3b1c" } },
    { id: "gio", who: "analyse", title: "Lúc nào đông nhất", goal: "Khớp duong-pho.md, chỉ ra giờ đông", doing: "Tìm giờ cao điểm", file: "gio-dong.svg", type: "chart", needs: ["pho"], seconds: 6, steps: ["read duong-pho.md", "compare gio", "draw 1 duong", "write gio-dong.svg"],
      output: { type: "chart", title: "Đông nhất từ 9 đến 11 giờ", labels: ["8", "9", "10", "11", "12"], series: [{ name: "Người", values: [40, 130, 160, 120, 70] }], note: "Số người mỗi giờ. Cứ năm người thì bốn người đến trong khoảng 9 đến 11 giờ." } },
  ],
};

/** The jobs of all looks, played word for word. Fetched when the first job comes in. */
export const SAMPLES: ScriptedJob[] = [...JOBS, FEAST, SHIP, BAKERY];

/** A sample, a worked example of an everyday job, or worksheets for whatever else was asked. The examples are only fetched when somebody needs one. */
export async function scriptedJob(ask: string, lang: Lang, samples: ScriptedJob[] = JOBS): Promise<Omit<Job, "tasks"> & { tasks: Scripted[]; final: Final }> {
  const sample = samples.find((job) => job.ask.toLowerCase() === ask.toLowerCase());
  if (sample) return { ...sample, lang: /[à-ỹđ]/i.test(sample.ask) ? "vi" : lang };
  const spoken = tongue(ask, lang);
  const kind = kindOfAsk(ask);
  if (kind) {
    try {
      const { fromLibrary } = await import("./library");
      return fromLibrary(kind, ask, spoken);
    } catch { /* The connection is gone. The worksheets are already here. */ }
  }
  return generalJob(ask, spoken);
}
