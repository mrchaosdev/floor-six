import { after, numberOf, readFacts } from "./facts";
import { purse, share, shareMoney, table, text, type Built, type Kit, type Piece } from "./kit";
import { PRODUCT } from "./match";

const sum = (list: number[]) => Math.round(list.reduce((all, one) => all + one, 0) * 100) / 100;

function party(k: Kit): Built {
  const { f, t, n, m, p, at, date, time } = k;
  const guests = f.people ?? 15;
  const total = purse(f, guests);
  const what = /cuoi|wedding/.test(f.text) ? t("Đám cưới", "The wedding") : /sinh nhat|birthday/.test(f.text) ? t("Tiệc sinh nhật", "Birthday party") : /tan gia|warming/.test(f.text) ? t("Tiệc tân gia", "Housewarming") : /thoi noi/.test(f.text) ? t("Tiệc thôi nôi", "First birthday") : /day thang/.test(f.text) ? t("Tiệc đầy tháng", "Baby’s first month") : /tat nien/.test(f.text) ? t("Tiệc tất niên", "Year-end party") : t("Bữa tiệc", "The party");
  const wedding = /cuoi|wedding/.test(f.text);
  /** More than a kitchen at home can feed. */
  const big = wedding || guests > 40;
  const kids = /(?:\d|\b(?:cho|for|may|nhieu)) ?(?:be|chau|tre|kids|children)\b|\b(?:be|con|chau|son|daughter|kid|child)\b[^,]{0,12}\d{1,2} ?(?:tuoi|years?)|\bday thang|thoi noi/.test(f.text);
  /** “12 bé” counts the children, “35 khách” counts everybody. */
  const onlyKids = kids && !/\d (?:nguoi lon|adults?|grown)/.test(f.text) && (/\d (?:bạn|bé|cháu|trẻ|đứa)(?!\p{L})/iu.test(f.raw) || /\d (?:\w+ )?(?:kids|children|chau|tre em)\b/.test(f.text));
  const shown = Math.min(guests, 30);
  const drinks = t(["Nước uống", "3 ly", n(guests * 3)], ["Drinks", "3 cups", n(guests * 3)]);
  const wrong = [drinks[0], drinks[1], n(guests * 2)];
  const money = total ? shareMoney(total, [55, 15, 15, 15]).map((part) => m(part)) : ["…", "…", "…", "…"];
  const parts: Piece[] = [
    { id: "guests", who: "gather", file: t("khach-moi.csv", "guests.csv"), title: t("Danh sách khách", "Guest list"), goal: t(`Đủ chỗ cho ${n(guests)} người, ai cũng có ô ghi món kiêng`, `Room for ${n(guests)} people, each with a box for what they cannot eat`),
      out: table(t(`${n(guests)} khách`, `${n(guests)} guests`), t(["#", "Tên", "Kiêng gì", "Đến?"], ["#", "Name", "Cannot eat", "Coming?"]),
        [...Array.from({ length: shown }, (_, i) => [String(i + 1), "…", "…", "…"]), ...(guests > shown ? [[`${shown + 1}–${n(guests)}`, t("chép thêm dòng", "copy the row"), "", ""]] : [])],
        t("Hỏi món kiêng ngay lúc mời: “Bạn có dị ứng hay kiêng món gì không?”", "Ask when you invite them: “Is there anything you cannot eat?”")) },
    { id: "shopping", who: "analyse", needs: ["guests"], file: t("di-cho.csv", "shopping.csv"), title: t("Mua bao nhiêu là đủ", "How much to buy"), goal: t(`Dòng nào cũng bằng phần mỗi người nhân với ${n(guests)}`, `Every line is the amount for one person times ${n(guests)}`),
      out: table(t(`Đi chợ cho ${n(guests)} người`, `Shopping for ${n(guests)}`), t(["Thứ cần mua", "Mỗi người", "Tất cả"], ["To buy", "Each", "Together"]), [
        t(["Món chính", "1 phần", n(guests)], ["Main dish", "1 plate", n(guests)]), t(["Món ăn chơi", "4 miếng", n(guests * 4)], ["Finger food", "4 pieces", n(guests * 4)]), drinks,
        t(["Bánh", "1 miếng", n(guests)], ["Cake", "1 slice", n(guests)]), t(["Đĩa, ly, khăn giấy", "1 bộ, dư 10%", n(Math.ceil((guests * 11) / 10))], ["Plates, cups, napkins", "1 set, 10% spare", n(Math.ceil((guests * 11) / 10))]),
      ], kids ? t("Trẻ nhỏ ăn ít hơn: món chính lấy nửa phần.", "Small children eat less: half a main dish will do.") + (onlyKids ? t(" Đếm thêm người lớn đi cùng bé.", " Count the adults who come along too.") : "") : t("Phần mỗi người là mức tạm tính. Tiệc trưa thì giảm món chính.", "The amounts for one person are a starting guess. At noon, take fewer main dishes.")),
      slip: [t(`${n(guests)} khách × 3 ly là ${n(guests * 3)}, đang ghi ${n(guests * 2)}`, `${n(guests)} guests × 3 cups is ${n(guests * 3)}, it says ${n(guests * 2)}`), wrong, drinks] },
    { id: "invite", who: "make1", file: "invitation.svg", title: t("Thiệp mời", "Invitation"), goal: t("Có đủ ngày, giờ, địa chỉ và hạn trả lời", "Has the day, the time, the address and a date to reply by"),
      out: { type: "poster", headline: what, lines: [`${date}, ${time}`, t("… ghi địa chỉ", "… add the address"), t("Nhắn lại giúp mình trước … nhé", "Please let us know before …")], picture: /cuoi|wedding/.test(f.text) ? "heart" : "star", background: "#f49ab5" } },
    { id: "day", who: "make2", file: t("lich-chay.csv", "run-sheet.csv"), title: t("Việc theo giờ", "Who does what, when"), goal: t("Đủ 8 mốc, mốc nào cũng có chỗ ghi tên một người", "8 moments, each with room for one name"),
      out: table(big ? t("Từ ba tháng trước đến lúc khách về", "From three months before to the last guest") : t("Từ một tuần trước đến lúc dọn", "From a week before to the washing-up"), t(["Khi nào", "Việc", "Ai lo"], ["When", "What", "Who"]), big ? t([
        [at("Trước 12 tuần", -84), "Chốt ngày, chỗ tổ chức, đặt cọc có giấy", "…"], [at("Trước 8 tuần", -56), "Ăn thử 2 nơi nấu, chọn 1", "…"], [at("Trước 4 tuần", -28), "Gửi thiệp, hỏi món kiêng", "…"], [at("Trước 1 tuần", -7), "Chốt số khách với bên nấu, xếp bàn", "…"],
        [at("Trước 1 ngày", -1), "Gọi lại từng bên, thử loa đèn", "…"], ["Trước 3 giờ", "Bày bàn, treo sơ đồ chỗ ngồi", "…"], ["Giờ đón khách", "Đón, dẫn chỗ, mời nước", "…"], ["Khi khách về", "Đếm đồ thuê, trả tiền theo giấy", "…"],
      ], [
        [at("12 weeks before", -84), "Fix the day and the place, pay the deposit against a receipt", "…"], [at("8 weeks before", -56), "Taste the food of 2 caterers, choose 1", "…"], [at("4 weeks before", -28), "Send invitations, ask what they cannot eat", "…"], [at("1 week before", -7), "Give the caterer the final number, seat the tables", "…"],
        [at("1 day before", -1), "Call everyone again, test sound and lights", "…"], ["3 hours before", "Lay the tables, hang the seating plan", "…"], ["Doors open", "Welcome people, show them their seats, drinks", "…"], ["When they leave", "Count what was hired, settle the bills", "…"],
      ]) : t([
        [at("Trước 7 ngày", -7), "Chốt số khách, đặt bánh", "…"], [at("Trước 2 ngày", -2), "Mua đồ khô, nước, đồ trang trí", "…"], [at("Trước 1 ngày", -1), "Mua đồ tươi, làm đá", "…"], ["Trước 3 giờ", "Nấu, bày bàn, thử loa", "…"],
        ["Giờ đón khách", "Mời nước, món ăn chơi", "…"], ["Sau 45 phút", "Lên món chính", "…"], ["Sau 2 giờ", "Cắt bánh, chụp ảnh chung", "…"], ["Sau 3 giờ", "Gói đồ thừa, dọn dẹp", "…"],
      ], [
        [at("7 days before", -7), "Fix the number, order the cake", "…"], [at("2 days before", -2), "Buy drinks, dry food, decorations", "…"], [at("1 day before", -1), "Buy fresh food, make ice", "…"], ["3 hours before", "Cook, lay the table, test the music", "…"],
        ["Doors open", "Drinks and finger food", "…"], ["After 45 min", "Main dish", "…"], ["After 2 hours", "Cake and a photo of everyone", "…"], ["After 3 hours", "Pack leftovers, clean up", "…"],
      ]), t("Mỗi việc ghi đúng một tên. Ghi “cả nhà” thì thường không ai làm.", "Write one name on each line. “Everybody” usually means nobody.")) },
    { id: "money", who: "make1", file: t("tien.csv", "money.csv"), title: t("Chia tiền", "Where the money goes"), goal: total ? t(`Bốn khoản cộng lại đúng ${m(total)}`, `The four amounts add up to ${m(total)}`) : t("Bốn khoản cộng lại đúng 100%", "The four shares add up to 100%"),
      out: table(t("Chia tiền", "Where the money goes"), t(["Khoản", "Phần", "Số tiền"], ["For", "Share", "Amount"]), [
        [t("Đồ ăn, nước uống", "Food and drinks"), "55%", money[0]], [wedding ? t("Trang phục, ảnh, thiệp", "Clothes, photos, cards") : t("Bánh", "Cake"), "15%", money[1]], [wedding ? t("Hoa, bánh, âm nhạc", "Flowers, cake, music") : t("Trang trí, trò chơi", "Decorations, games"), "15%", money[2]], [t("Để dành phát sinh", "Kept for surprises"), "15%", money[3]], [t("Tổng", "Total"), "100%", total ? m(total) : "…"],
      ], t("Cách chia này là gợi ý để bắt đầu, bạn đổi thoải mái.", "This split is a place to start. Change it as you like.")) },
  ];
  return {
    parts,
    assumed: [f.people ? "" : t("Chưa có số khách nên tính thử cho 15 người", "No number of guests given, so this counts with 15"), total ? "" : t("Chưa có số tiền nên chỉ chia theo phần trăm", "No budget given, so the money is split in per cent"), t("Mỗi người 1 phần món chính, 4 miếng ăn chơi, 3 ly nước", "One main dish, 4 bites and 3 drinks for each person"), onlyKids && f.people ? t(`${n(guests)} là số bé, chưa tính người lớn đi cùng`, `${n(guests)} is the children, not the adults who come along`) : ""],
    summary: p(t(`Làm theo thứ tự này: mời khách, chốt số người, rồi mới đi chợ. ${n(guests)} khách thì cần ${n(guests)} phần món chính và ${n(guests * 3)} ly nước.`, `Do it in this order: invite, settle the number, then go shopping. For ${n(guests)} guests that is ${n(guests)} main dishes and ${n(guests * 3)} drinks.`),
      total ? t(`Có ${m(total)}, tức khoảng ${m(Math.floor(total / guests))} mỗi khách. Giữ lại ${money[3]} cho việc phát sinh.`, `You have ${m(total)}, about ${m(Math.floor(total / guests))} for each guest. Keep ${money[3]} for surprises.`) : ""),
    todo: [t(`Ghi ${f.date ? "" : "ngày, "}${f.time ? "" : "giờ, "}địa chỉ vào thiệp trước khi gửi.`, `Add ${f.date ? "" : "the day, "}${f.time ? "" : "the time "}${f.date && f.time ? "" : "and "}the address to the invitation before you send it.`), t("Số khách đổi thì tính lại bảng đi chợ.", "When the number of guests changes, count the shopping again.")],
  };
}

function move(k: Kit): Built {
  const { f, t, m, p, at, date } = k;
  const total = purse(f, 1);
  const cap = total ? m(total) : "…";
  // “In 5 days” leaves no room for four weeks. One day is how long the move itself takes.
  const said = /(\d+) ngay nua\b/.exec(f.text)?.[1];
  const left = f.day ? 0 : said ? Number(said) : f.days ?? (f.weeks ?? 0) * 7;
  const soon = left > 1 && left < 28 ? left : 0;
  const start = (i: number, vi: string, en: string) => { const days = [soon, soon, Math.ceil(soon / 2), Math.ceil(soon / 4)][i]; return soon ? (i > 1 ? t(`Trước ${days} ngày`, `${k.s(days, "", "day")} before`) : t(`Hôm nay, còn ${days} ngày`, `Today, ${days} days to go`)) : at(t(vi, en), [-28, -21, -14, -7][i]); };
  const right = t([at("Sau 1 ngày", 1), "Báo cắt điện, nước, mạng ở chỗ cũ"], [at("1 day after", 1), "Cut off power, water and internet at the old place"]);
  const parts: Piece[] = [
    { id: "rooms", who: "gather", file: t("do-dac.csv", "rooms.csv"), title: t("Đồ nào đi, đồ nào bỏ", "What comes along"), goal: t("Đủ 5 khu trong nhà, khu nào cũng có đồ đóng trước và đồ để cuối", "5 areas, each with what to pack first and what to pack last"),
      out: table(t("Đi từng phòng một", "Room by room"), t(["Khu", "Đóng trước", "Để cuối cùng", "Số thùng"], ["Area", "Pack first", "Pack last", "Boxes"]), t([
        ["Bếp", "Nồi ít dùng, đồ khô", "Ấm nước, 1 nồi, chén đũa", "…"], ["Phòng ngủ", "Đồ trái mùa, chăn dày", "Quần áo 3 ngày, ga giường", "…"], ["Phòng khách", "Sách, tranh, đồ trưng bày", "Bộ phát wifi, đèn", "…"], ["Phòng tắm", "Khăn dự trữ, chai chưa mở", "Bàn chải, giấy, thuốc", "…"], ["Ban công, kho", "Dụng cụ, đồ lâu không đụng tới", "Chổi, túi rác", "…"],
      ], [
        ["Kitchen", "Pans you rarely use, dry food", "Kettle, one pan, cutlery", "…"], ["Bedroom", "Clothes for another season", "Clothes for 3 days, bedding", "…"], ["Living room", "Books, pictures, ornaments", "Router, a lamp", "…"], ["Bathroom", "Spare towels, unopened bottles", "Toothbrushes, paper, medicine", "…"], ["Storage", "Tools, things nobody touches", "Broom, bin bags", "…"],
      ]), t("Đồ một năm chưa đụng tới: cho, bán hoặc bỏ trước khi đóng thùng.", "Not touched for a year? Give it away, sell it or throw it out before you pack.")) },
    { id: "dates", who: "make1", file: t("moc-thoi-gian.csv", "countdown.csv"), title: t("Mốc thời gian", "Countdown"), goal: t("Đủ 8 mốc, điện nước chỉ cắt sau ngày chuyển", "8 steps, and nothing is cut off before moving day"),
      out: table(t(`Ngày chuyển: ${date}`, `Moving day: ${date}`), t(["Khi nào", "Việc"], ["When", "What"]), t([
        [start(0, "Trước 4 tuần", "4 weeks before"), "Xem lại hợp đồng thuê: báo trước bao lâu, lấy lại cọc thế nào"], [start(1, "Trước 3 tuần", "3 weeks before"), "Hỏi giá 3 bên chuyển đồ, gom thùng"], [start(2, "Trước 2 tuần", "2 weeks before"), "Đóng đồ ít dùng, báo địa chỉ mới"], [start(3, "Trước 1 tuần", "1 week before"), "Hẹn giờ thang máy, chỗ đậu xe ở cả hai nơi"], [at("Trước 1 ngày", -1), "Rút tủ lạnh, soạn túi đồ cho đêm đầu"], ["Ngày chuyển", "Chụp số điện nước hai nơi, đếm thùng lúc lên và xuống xe"], right, [at("Sau 1 tuần", 7), "Trả chìa khóa, nhận lại cọc, đổi địa chỉ các tài khoản"],
      ], [
        [start(0, "Trước 4 tuần", "4 weeks before"), "Read the lease: how much notice, how to get the deposit back"], [start(1, "Trước 3 tuần", "3 weeks before"), "Ask 3 movers for a price, collect boxes"], [start(2, "Trước 2 tuần", "2 weeks before"), "Pack what you rarely use, tell people the new address"], [start(3, "Trước 1 tuần", "1 week before"), "Book the lift and parking at both ends"], [at("1 day before", -1), "Unplug the fridge, pack a bag for the first night"], ["Moving day", "Photograph the meters, count boxes on and off the van"], right, [at("1 week after", 7), "Hand back the keys, get the deposit, change your address"],
      ])),
      slip: [t("Cắt điện trước ngày chuyển thì dọn trong bóng tối", "Power goes off before moving day. You need it"), [at(t("Trước 1 ngày", "1 day before"), -1), right[1]], right] },
    { id: "message", who: "make2", file: t("tin-nhan.txt", "message.txt"), title: t("Tin nhắn báo chuyển nhà", "Messages to send"), goal: t("Có 2 tin gửi được ngay, tin nào cũng có ngày và địa chỉ", "2 messages ready to send, each with the day and the address"),
      out: text(t("Hai tin nhắn soạn sẵn", "Two messages, ready to send"), t("Gửi chủ nhà:", "To the landlord:"), t(`“Chào anh/chị, em thuê phòng … ở … . Em sẽ dọn đi vào ${date}. Trong tuần sau đó, anh/chị cho em hẹn một ngày để xem phòng, trả chìa khóa, chốt điện nước và nhận lại cọc với ạ.”`, `“Hello, I rent … at … . I am moving out on ${date}. Could we agree on a day in the week after to go through the flat, hand back the keys, read the meters and return the deposit?”`),
        t("Gửi bạn bè, người thân:", "To friends and family:"), t(`“Từ ${date} mình ở chỗ mới: … ghi địa chỉ. Ai gửi đồ cho mình thì đổi địa chỉ giúp nhé.”`, `“From ${date} our new address is … . Please send anything there from now on.”`)) },
    { id: "movers", who: "analyse", needs: ["rooms"], file: t("hoi-gia.csv", "quotes.csv"), title: t("So giá 3 bên chuyển đồ", "Compare three movers"), goal: t("6 câu hỏi giống nhau cho cả 3 bên", "The same 6 questions for all 3"),
      out: table(t("Hỏi ba bên cùng một câu", "Ask all three the same"), t(["Hỏi", "Bên A", "Bên B", "Bên C"], ["Question", "A", "B", "C"]), t([
        ["Trọn gói bao nhiêu? Gồm gì?", "…", "…", "…"], ["Thêm thùng, thêm tầng tính sao?", "…", "…", "…"], ["Có tháo lắp tủ, giường không?", "…", "…", "…"], ["Hỏng đồ thì đền thế nào?", "…", "…", "…"], ["Đặt cọc bao nhiêu? Dời ngày được không?", "…", "…", "…"], [`Có vượt mức chi ${cap} không?`, "…", "…", "…"],
      ], [
        ["Full price? What is included?", "…", "…", "…"], ["Extra boxes or stairs?", "…", "…", "…"], ["Do you take beds and wardrobes apart?", "…", "…", "…"], ["What if something breaks?", "…", "…", "…"], ["Deposit? Can the day change?", "…", "…", "…"], [`Within my limit of ${cap}?`, "…", "…", "…"],
      ]), t("Gửi kèm số thùng và ảnh đồ lớn trong do-dac.csv. Giá báo qua điện thoại hay tăng vì thiếu hai thứ này.", "Send the number of boxes and photos of the big things from rooms.csv, so the price does not grow on the day.")) },
  ];
  return {
    parts,
    assumed: [f.date ? "" : soon ? t(`Còn ${soon} ngày là chuyển, nên các mốc dồn lại cho vừa`, `The move is in ${soon} days, so the steps are packed closer together`) : t("Chưa có ngày chuyển nên các mốc tính lùi từ ngày đó", "No moving day given, so the steps count back from it"), t("Đang ở nhà thuê. Nhà của mình thì bỏ phần trả phòng và lấy cọc", "You rent. If you own the place, skip the notice and the deposit")],
    summary: p(t("Hai việc nên làm ngay hôm nay: xem hợp đồng thuê phải báo trước bao lâu, và nhắn hỏi giá 3 bên chuyển đồ.", "Two things to do today: read how much notice the lease wants, and ask 3 movers for a price."), t("Điện, nước, mạng ở chỗ cũ để tới hôm sau ngày chuyển mới cắt. Túi đồ đêm đầu đi theo người, không lên xe tải.", "Keep power, water and internet at the old place until the day after. The bag for the first night travels with you, not in the van.")),
    todo: [f.day ? t("Mốc nào đã qua thì làm ngay hôm nay.", "Any date that has already passed: do that one today.") : f.date ? t(`Đổi các mốc “trước mấy tuần” ra ngày thật, tính từ ${date}.`, `Turn “weeks before” into real dates, counting back from ${date}.`) : t("Ghi ngày chuyển, rồi đổi các mốc ra ngày thật.", "Fill in the moving day, then turn the steps into real dates."), t("Thời hạn báo trước và tiền cọc: xem đúng trong hợp đồng của bạn.", "Notice and deposit: go by what your own lease says."), t("Chủ nhà nói khác hợp đồng? Đây không phải tư vấn pháp lý: hỏi phường, xã hoặc nơi tư vấn pháp luật miễn phí.", "Does the landlord say something else? This is not legal advice: ask a tenants’ advice service.")],
  };
}

const NOWHERE = /^(choi|hoc|lam|phuot|bien|nui|xa|gia dinh|nhom|mot minh|nuoc ngoai|trong nuoc|nghi|he|tet|cuoi tuan|ban be|ca nha|tu tuc|mua|ngay|den|toi|ke hoach|ve|bo|nhau|family|friends|plan|go|do|work|see|be|have|save|the beach|beach|somewhere|visit|travel|book|take|relax|help|make)\b/;
function trip(k: Kit): Built {
  const { f, t, n, m, s, p } = k;
  const days = Math.min(f.days ?? (f.weeks && f.weeks < 5 ? f.weeks * 7 : /cuoi tuan|weekend/.test(f.text) ? 2 : 3), 60);
  const people = f.people ?? 2;
  const nights = days - 1;
  const rooms = Math.ceil(people / 2);
  const total = purse(f, people);
  const named = /(?:^|\s)(?:ở|đến|tới|ra|vào|đi|lịch|trình|to|in|visit|visiting|around)\s+((?:\p{Lu}[\p{L}'’.-]*)(?:\s\p{Lu}[\p{L}'’-]*){0,3})/u.exec(f.raw)?.[1];
  const low = named ?? after(f, /\b(?:du lich|di choi|di|den|trip to|travel to|visit(?:ing)?|days in|weekend in|vacation in|holiday in|to)\b/, NOWHERE, 4);
  const place = (low || "").replace(/(^|\s)(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase()).slice(0, 40);
  const where = place || t("nơi đến", "your destination");
  const shown = Math.min(days, 14);
  const day = (i: number) => (days === 1 ? t(["Đi sớm, … giờ", "Một điểm chính: …", "Về trước … giờ"], ["Leave early, at …", "One main thing: …", "Home by …"])
    : i === 0 ? t(["Đi, … giờ xuất phát", "Nhận phòng, đi bộ quanh chỗ ở", "Ăn gần chỗ ở, ngủ sớm"], ["Travel, leave at …", "Check in, walk around", "Eat nearby, early night"])
    : i === days - 1 ? t(["Mua quà, trả phòng", "Về, … giờ", "Ở nhà"], ["Presents, check out", "Travel back, at …", "Home"])
    : t([["Cảnh đẹp nhất, đi trước 8 giờ: …", "Cà phê, một chỗ gần đó: …", "Đặc sản: …"], ["Chợ, khu phố cũ: …", "Bảo tàng hoặc chỗ có mái che: …", "Đi dạo, ăn vặt: …"], ["Ngủ bù", "Quay lại chỗ thích nhất", "Để trống"], ["Đi xa nửa ngày: …", "Về nghỉ sớm", "Quán người ở đó hay ăn: …"]],
      [["The best view, before 8: …", "Coffee, something nearby: …", "Something local to eat: …"], ["Market, old town: …", "Museum, or a place with a roof: …", "A walk and snacks: …"], ["Sleep in", "Back to the place you liked best", "Leave it open"], ["Half a day out of town: …", "Back early, rest", "Where the locals eat: …"]])[(i - 1) % 4]);
  const bed: [string, string, string] = [t("Chỗ ngủ", "Beds"), `${s(nights, "đêm", "night")} × ${s(rooms, "phòng", "room")}`, n(nights * rooms)];
  const meals: [string, string, string] = [t("Bữa ăn", "Meals"), `${s(days, "ngày", "day")} × ${n(people)} × 3`, n(days * people * 3)];
  const weights = nights ? [30, 30, 25, 10, 5] : [40, 0, 35, 15, 10];
  const money = total ? shareMoney(total, weights) : [];
  const rows = [
    [t("Đi lại", "Travel"), `${s(people, "người", "person").replace("persons", "people")} × ${t("2 lượt", "2 ways")}`, n(people * 2), 0], [...bed, 1], [...meals, 2], [t("Vé, trò chơi", "Tickets"), `${n(people)} × ${t("số điểm", "places")}`, "…", 3], [t("Phát sinh", "Surprises"), "", "", 4],
  ] as [string, string, string, number][];
  const line = ([name, how, count, i]: [string, string, string, number]) => [name, count ? `${how} = ${count}` : "", total ? m(money[i]) : "…"];
  const used = nights ? rows : rows.filter(([, , , i]) => i !== 1);
  const costs = [...used.map(line), [t("Tổng", "Total"), "", total ? m(total) : "…"]];
  const right = line(nights ? rows[1] : rows[2]);
  const wrong = nights ? [right[0], `${s(days, "đêm", "night")} × ${s(rooms, "phòng", "room")} = ${n(days * rooms)}`, right[2]] : [right[0], `${meals[1]} = ${n(days * people * 2)}`, right[2]];
  const parts: Piece[] = [
    { id: "check", who: "gather", file: t("can-tra.csv", "look-up.csv"), title: t("Tra trước khi đặt", "Look up before you book"), goal: t("7 điều, điều nào cũng có chỗ tra và ô ghi kết quả", "7 things, each with where to look and room for the answer"),
      out: table(t(`Tra về ${where}`, `Before you book: ${where}`), t(["Cần biết", "Tra ở đâu", "Kết quả"], ["What", "Where to look", "Answer"]), t([
        ["Thời tiết đúng dịp đi", "Trang dự báo thời tiết", "…"], ["Vé xe, tàu, máy bay", "Trang của chính hãng", "…"], ["Giá phòng cho đúng ngày", "Hai trang đặt phòng", "…"], ["Điểm chính mở cửa ngày nào", "Trang của điểm đó", "…"], ["Hủy hay đổi ngày mất bao nhiêu", "Điều kiện của vé, phòng", "…"], ["Đi lại trong vùng", "Bản đồ, hỏi chỗ ở", "…"], ["Giấy tờ cần mang", "Hãng vé, nơi cấp", "…"],
      ], [
        ["Weather at that time", "A weather service", "…"], ["Tickets there and back", "The company itself", "…"], ["Rooms on your dates", "Two booking sites", "…"], ["When the main sight is open", "Its own website", "…"], ["Cost of cancelling", "Terms of ticket and room", "…"], ["Getting around", "Map, ask your host", "…"], ["Papers you need", "Airline, embassy", "…"],
      ]), t("Ghi cả ngày bạn tra, vì giá thay đổi liên tục.", "Write down the day you looked. Prices keep moving.")) },
    { id: "days", who: "make1", file: t("lich-trinh.csv", "itinerary.csv"), title: t("Lịch từng ngày", "Day by day"), goal: t(`Đủ ${n(days)} ngày, mỗi buổi không quá một điểm chính`, `All ${n(days)} days are there, never more than one main thing at a time`),
      out: table(`${place ? `${place}, ` : ""}${s(days, "ngày", "day")}`, t(["Ngày", "Sáng", "Chiều", "Tối"], ["Day", "Morning", "Afternoon", "Evening"]),
        Array.from({ length: shown }, (_, i) => [i === 13 && days > 14 ? `14–${days}` : String(i + 1), ...(i === 13 && days > 14 ? t(["Lặp lại cách xếp này", "", ""], ["Repeat this pattern", "", ""]) : day(i))]),
        t("Mỗi buổi một điểm thôi. Trời mưa thì đổi buổi có mái che lên trước. Hỏi chỗ ở: “Khách hay tiếc vì bỏ lỡ chỗ nào?”", "One thing at a time. If it rains, swap in the place with a roof. Ask your host: “What do guests regret missing?”")) },
    { id: "cost", who: "analyse", needs: ["check"], file: t("chi-phi.csv", "costs.csv"), title: t("Tính tiền chuyến đi", "What it costs"), goal: nights ? t(`${days} ngày thì tính ${nights} đêm, cho ${n(people)} người`, `${days} days means ${nights} night${nights > 1 ? "s" : ""}, for ${n(people)}`) : t(`Tính đủ 3 bữa cho ${n(people)} người`, `3 meals for all ${n(people)}`),
      out: table(t(`${n(people)} người, ${days} ngày${nights ? ` ${nights} đêm` : ""}`, `${n(people)} ${people > 1 ? "people" : "person"}, ${s(days, "", "day")}`), t(["Khoản", "Số lượng", total ? "Mức chi" : "Tiền"], ["For", "How many", total ? "Limit" : "Money"]), costs,
        t(`${total ? "Mức chi là gợi ý chia. " : ""}Lấy giá trong can-tra.csv nhân với số lượng.`, `${total ? "The limits are a suggested split. " : ""}Multiply the count by the price in look-up.csv.`)),
      slip: [nights ? t(`Đi ${days} ngày chỉ ngủ ${nights} đêm, đang tính ${days}`, `${days} days is ${s(nights, "", "night")}, not ${days}`) : t("Ghi 3 bữa mà nhân có 2", "It says 3 meals but counts 2"), wrong, right] },
    { id: "bag", who: "make2", file: t("hanh-ly.csv", "packing.csv"), title: t("Đồ mang theo", "Packing list"), goal: t(`Có số lượng cho một người và cho cả ${n(people)} người`, `Has the count for one person and for all ${n(people)}`),
      out: table(t("Xếp đồ", "Packing"), t(["Mang theo", "Một người", "Cả nhóm"], ["To pack", "One person", "Everyone"]), [
        [t("Áo", "Tops"), n(Math.min(days, 7)), n(Math.min(days, 7) * people)], [t("Đồ lót, tất", "Underwear, socks"), n(Math.min(days, 7) + 1), n((Math.min(days, 7) + 1) * people)], [t("Quần", "Trousers"), n(Math.ceil(Math.min(days, 7) / 2)), n(Math.ceil(Math.min(days, 7) / 2) * people)], [t("Áo khoác", "Jacket"), "1", n(people)], [t("Giấy tờ tùy thân", "ID"), "1", n(people)], [t("Sạc, pin dự phòng", "Charger, power bank"), t("chung", "shared"), n(Math.ceil(people / 2))], [t("Túi thuốc", "First-aid kit"), t("chung", "shared"), "1"],
      ], days > 7 ? t("Đi hơn 7 ngày thì mang đồ cho 7 ngày rồi giặt.", "Longer than a week: pack for 7 days and do laundry.") : t("Chụp ảnh giấy tờ, gửi cho một người ở nhà.", "Photograph your papers and send them to someone at home.")) },
  ];
  return {
    parts,
    assumed: [f.days || f.weeks ? "" : /cuoi tuan|weekend/.test(f.text) ? t("Cuối tuần tính là 2 ngày", "A weekend is counted as 2 days") : t(`Chưa có số ngày nên tính thử ${days} ngày`, `No length given, so this counts with ${days} days`), f.people ? "" : t("Chưa có số người nên tính thử 2 người", "No number of people given, so this counts with 2"), nights ? t("Hai người một phòng, ngày ăn 3 bữa", "Two to a room, 3 meals a day") : t("Ngày ăn 3 bữa", "3 meals a day")],
    summary: p(t(`${place ? `${place}: ` : ""}${days} ngày${nights ? `, ${nights} đêm` : ""} cho ${n(people)} người${nights ? `, cần ${rooms} phòng` : ""} và ${n(days * people * 3)} bữa ăn.`, `${place ? `${place}: ` : ""}${s(days, "", "day")}${nights ? `, ${s(nights, "", "night")}` : ""} for ${n(people)}${nights ? `, ${s(rooms, "", "room")}` : ""} and ${n(days * people * 3)} meals.`),
      total ? t(`Có ${m(total)} cho cả nhóm, tức ${m(Math.floor(total / people))} mỗi người. Trừ tiền vé trước, còn bao nhiêu mới chọn phòng.`, `${m(total)} for the group is ${m(Math.floor(total / people))} each. Take off the tickets first, then choose a room with what is left.`) : t("Đặt theo thứ tự: vé đi lại, chỗ ngủ, rồi mới tới vé tham quan.", "Book in this order: travel, beds, then tickets.")),
    todo: [t("Tra giá thật rồi điền vào can-tra.csv. Ở đây chưa có giá nào.", "Look up real prices and put them in look-up.csv. There are none here."), t("Chọn một điểm chính cho mỗi ngày.", "Choose one main thing for each day.")],
  };
}

function event(k: Kit): Built {
  const { f, t, n, m, s, p, date, time } = k;
  const people = f.people ?? 30;
  const adults = Math.max(1, Math.ceil(people / 10));
  const all = people + adults;
  const total = purse(f, people);
  const school = /\b(lop|hoc sinh|truong|class|school|pupils|students|field)\b/.test(f.text);
  const money = total ? shareMoney(total, [40, 30, 15, 15]).map((one) => m(one)) : ["…", "…", "…", "…"];
  const right = [t("Chỗ ngồi, suất ăn", "Seats and meals"), `${n(people)} + ${n(adults)}`, n(all)];
  const who = school ? t("học sinh", "children") : t("người tham gia", "guests");
  const parts: Piece[] = [
    { id: "list", who: "gather", file: t("danh-sach.csv", "list.csv"), title: t("Danh sách và liên hệ", "Names and contacts"), goal: t(`Đủ ${n(people)} dòng, dòng nào cũng có số điện thoại`, `${n(people)} lines, each with a phone number`),
      out: table(t(`${n(people)} ${who}`, `${n(people)} ${who}`), t(["#", "Tên", school ? "Số phụ huynh" : "Điện thoại", "Dị ứng, thuốc"], ["#", "Name", school ? "Parent’s number" : "Phone", "Allergy, medicine"]), [...Array.from({ length: Math.min(people, 10) }, (_, i) => [String(i + 1), "…", "…", "…"]), ...(people > 10 ? [[`11–${n(people)}`, t("chép thêm dòng", "copy the row"), "", ""]] : [])],
        t("In một bản giấy cho mỗi người phụ trách, phòng khi điện thoại hết pin.", "Print one for every adult. Phones run out.")) },
    { id: "groups", who: "analyse", file: t("chia-nhom.csv", "groups.csv"), title: t("Chia nhóm, tính suất", "Groups and head count"), goal: t(`Suất và chỗ ngồi tính cả người phụ trách, đủ ${n(all)}`, `Seats and meals count the adults too: ${n(all)}`),
      out: table(t("Đếm người", "Head count"), t(["Cần", "Cách tính", "Số"], ["What", "How", "Count"]), [[t("Nhóm, mỗi nhóm tối đa 10", "Groups of 10 at most"), `${n(people)} ÷ 10`, n(Math.ceil(people / 10))], [t("Người phụ trách, mỗi nhóm 1", "Adults, 1 for each group"), `${n(Math.ceil(people / 10))} × 1`, n(adults)], right, [t("Nước, chai dự phòng 10%", "Water, 10% spare"), `${n(all)} + 10%`, n(Math.ceil((all * 11) / 10))]],
        t("Mỗi nhóm 10 người là mức tạm chọn. Có trẻ nhỏ thì chia nhóm nhỏ hơn, và theo quy định của trường nếu có.", "Groups of 10 are a guess. Make them smaller for young children, and follow your school’s own rules.")),
      slip: [t(`Quên ${n(adults)} người phụ trách: cần ${n(all)} chỗ`, `Forgot the ${n(adults)} adult${adults > 1 ? "s" : ""}: that makes ${n(all)}`), [right[0], n(people), n(people)], right] },
    { id: "day", who: "make1", file: t("chuong-trinh.csv", "programme.csv"), title: t("Chương trình trong ngày", "Programme"), goal: t("Đủ 8 mốc, có điểm danh 3 lần và phương án khi mưa", "8 steps, 3 head counts and a plan for rain"),
      out: table(t(`Chương trình, ${date}`, `Programme, ${date}`), t(["Lúc", "Việc", "Ai lo"], ["When", "What", "Who"]), [
        [time, t("Tập trung, điểm danh lần 1", "Meet, head count 1"), "…"], ...t([["+30 phút", "Di chuyển hoặc đón khách", "…"], ["+1 giờ", "Mở đầu: nói lịch và nội quy, 10 phút", "…"], ["+1 giờ 15", "Hoạt động chính: …", "…"], ["+3 giờ", "Ăn trưa, điểm danh lần 2", "…"], ["+4 giờ", "Hoạt động nhóm: …", "…"], ["+5 giờ 30", "Chụp ảnh, dọn, điểm danh lần 3", "…"], ["Nếu mưa", "Chuyển vào … , đổi sang …", "…"]],
          [["+30 min", "Travel, or welcome people", "…"], ["+1 hour", "Opening: plan and rules, 10 min", "…"], ["+1 h 15", "Main activity: …", "…"], ["+3 hours", "Lunch, head count 2", "…"], ["+4 hours", "Group activity: …", "…"], ["+5 h 30", "Photo, clean up, head count 3", "…"], ["If it rains", "Move to … and do … instead", "…"]]),
      ]) },
    { id: "letter", who: "make2", file: t("thu-moi.txt", "letter.txt"), title: school ? t("Thư gửi phụ huynh", "Letter to parents") : t("Thư mời", "Invitation"), goal: t("Trả lời đủ: khi nào, ở đâu, bao nhiêu tiền, mang gì, hỏi ai", "Says when, where, how much, what to bring and who to ask"),
      out: text(school ? t("Thư gửi phụ huynh", "Letter to parents") : t("Thư mời", "Invitation"), school ? t("Kính gửi quý phụ huynh,", "Dear parents,") : t("Chào mọi người,", "Hello everyone,"),
        t(`Chúng tôi tổ chức … tên hoạt động vào ${date}, tập trung lúc ${time} tại … . Dự kiến về lúc … .`, `We are organising … on ${date}. We meet at ${time} at … and finish at about … .`),
        total ? t(`Chi phí dự kiến ${m(Math.ceil(total / people))} mỗi người, gồm … .`, `It costs about ${m(Math.ceil(total / people))} each. That includes … .`) : t("Chi phí … mỗi người, gồm … .", "It costs … each. That includes … ."),
        t("Nhớ mang: nước, mũ, áo mưa, thuốc riêng nếu có.", "Please bring: water, a hat, a raincoat and any medicine you need."), school ? t("Vui lòng ký và gửi lại trước ngày … : Tôi đồng ý cho con … tham gia. Dị ứng, bệnh cần lưu ý: … Số điện thoại: …", "Please sign and return by … : My child … may take part. Allergies or illnesses: … Phone: …") : t("Báo lại trước ngày … để chúng tôi đặt đủ suất. Có gì hỏi … , số … .", "Let us know by … so we order enough food. Questions? Ask … on … .")) },
    ...(total ? [{ id: "money", who: "make1", needs: ["groups"], file: t("tien.csv", "money.csv"), title: t("Chia tiền", "Where the money goes"), goal: t(`Bốn khoản cộng lại đúng ${m(total)}`, `The four amounts add up to ${m(total)}`),
      out: table(t("Chia tiền", "Where the money goes"), t(["Khoản", "Mức chi"], ["For", "Limit"]), [[t("Xe hoặc chỗ tổ chức", "Bus or venue"), money[0]], [t(`Ăn uống cho ${n(all)} người`, `Food for ${n(all)}`), money[1]], [t("Hoạt động, vật dụng", "Activities"), money[2]], [t("Phát sinh", "Surprises"), money[3]], [t("Tổng", "Total"), m(total)]], t("Tỉ lệ chia là gợi ý. Có báo giá thật thì sửa lại.", "The split is a suggestion. Change it once you have real quotes.")) } satisfies Piece] : []),
  ];
  return {
    parts,
    assumed: [f.people ? "" : t("Chưa có số người nên tính thử 30", "No number given, so this counts with 30"), t("Mỗi nhóm tối đa 10 người, có 1 người phụ trách", "Groups of 10 at most, one adult each"), t("Hoạt động gọn trong một ngày", "It all fits in one day")],
    summary: p(t(`${n(people)} ${who} và ${n(adults)} người phụ trách là ${n(all)}. Đặt xe, đặt cơm đều theo số ${n(all)}.`, `${n(people)} ${who} and ${s(adults, "", "adult")} make ${n(all)}. Order seats and food for ${n(all)}.`), t("Gửi thư trước, có người trả lời rồi mới đặt cọc. Điểm danh 3 lần: lúc đi, giữa buổi, lúc về.", "Send the letter first, and pay deposits when the answers are in. Count heads 3 times: leaving, midway and before going home.")),
    todo: [t("Điền chỗ trống trong thư rồi mới gửi.", "Fill the blanks in the letter before you send it."), school ? t("Hỏi trường: cần xin phép ai, bao nhiêu người lớn đi cùng.", "Ask the school who has to approve it and how many adults must come along.") : t("Hỏi nơi tổ chức về sức chứa và giờ được dùng.", "Ask the venue how many it holds and until when.")],
  };
}

function budget(k: Kit): Built {
  const { f, t, m, p } = k;
  // What they want to keep and what they earn can stand in one sentence, in any order.
  // “Save up for a car, $5,000” is one thought, unless there is an income to tell it from.
  const paid = /\b(?:luong|thu nhap|income|salary|earn|paycheck|kiem duoc|(?:i|we) make)\b/.test(f.text);
  const said = new RegExp(`\\b(?:tiet kiem|de danh|save|saving|put aside)\\b(?:(?!luong|thu nhap|income|salary|earn|paycheck)[^\\d$€£${paid ? "," : ""};.]){0,24}([$€£]?\\d[\\d.,]*(?! ?%) ?(?:(?:trieu|tr|cu|k|nghin|ngan|ty|m|million|thousand)\\b(?: ruoi\\b|\\d)?)?)`).exec(f.text);
  const from = said ? said.index + said[0].length - said[1].length : 0;
  const kept = said ? readFacts(f.raw.slice(from), f.lang) : undefined;
  const months = kept?.weeks && !/(?:moi|hang|\/) ?thang|(?:a|per|every|each|\/) ?month|monthly/.test(f.text.slice(from)) ? Math.max(1, Math.round(kept.weeks / 4)) : 1;
  // “Earn 2500 dollars, saving 400 a month” names the currency once.
  const bare = said && f.money && f.money.sign !== "đ" && !/^ ?(?:%|\/|days?|weeks?|months?(?! )|years?|people)/.test(f.text.slice(from + said[1].length)) ? numberOf(said[1].trim().replace(/[.,]$/, "")) : 0;
  const wish = Math.round((kept?.money?.value ?? (bare >= 10 ? bare : 0)) / months);
  const given = (said && wish ? readFacts(`${f.raw.slice(0, said.index)}, ${f.raw.slice(from + said[1].length)}`, f.lang).money : f.money)?.value ?? 0;
  // A year or a week of pay is turned into a month.
  const pay = /\b(?:salary|earn|make|income|luong|thu nhap)\b(?: \w+){0,3}? [$€£]?\d[\d.,]* ?(?:(?:k|m|trieu|tr|ty|nghin|ngan|thousand|million|dollars?|usd|euros?|pounds?|dong)\b ?){0,2}(?:\/ ?|(?:a|per|each|every|mot|moi|hang) )(year|nam|week|tuan)\b/.exec(f.text)?.[1];
  const income = pay ? Math.round((given * (/^(?:year|nam)/.test(pay) ? 1 : 52)) / 12) : given;
  const part = Number(/\b(?:tiet kiem|de danh|save|saving|put aside)\b[^\d$€£,;.]{0,16}(\d{1,2}) ?%/.exec(f.text)?.[1] ?? 0);
  const tooMuch = income > 0 && wish >= income;
  const goal = tooMuch ? 0 : wish || Math.round((income * part) / 100);
  const rest = income - goal;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(rest, 1))) - 2);
  const planned = income && goal ? [...(rest % step ? shareMoney(rest, [30, 20, 10, 10, 10]) : share(rest, [30, 20, 10, 10, 10], step)), goal] : undefined;
  const weights = planned ? share(100, planned) : [30, 20, 10, 10, 10, 20];
  const names = t(["Nhà, điện, nước, mạng", "Ăn uống, đi chợ", "Đi lại", "Con cái, sức khỏe", "Vui chơi, mua sắm", "Để dành, trả nợ"], ["Home, power, internet", "Food", "Getting around", "Children, health", "Fun and shopping", "Savings and debt"]);
  const money = planned ?? (income ? shareMoney(income, weights) : []);
  const rows = names.map((name, i) => [name, `${weights[i]}%`, income ? m(money[i]) : "…"]);
  const extra = income ? Math.round(income * 0.1) : 0;
  const fun = 4;
  const wrong = [names[fun], `${weights[fun] + 10}%`, income ? m(money[fun] + extra) : "…"];
  // What is spent little by little; the rest leaves the account once a month.
  const loose = income ? sum([money[1], money[2], money[4]]) : 0;
  const weeks = income ? share(loose, [1, 1, 1, 1], loose % 1 ? 0.01 : 1) : [];
  const parts: Piece[] = [
    { id: "real", who: "gather", file: t("thang-truoc.csv", "last-month.csv"), title: t("Tháng trước tiêu gì", "What last month cost"), goal: t("Đủ 6 nhóm, số lấy từ sao kê hoặc hóa đơn", "All 6 groups, taken from bank statements or receipts"),
      out: table(t("Tháng trước", "Last month"), t(["Nhóm", "Xem ở đâu", "Đã tiêu"], ["Group", "Where to look", "Spent"]), names.map((name, i) => [name, t(["Hóa đơn, tin nhắn báo tiền", "Sao kê, app giao đồ ăn", "Xăng, app gọi xe", "Học phí, nhà thuốc", "Đơn mua online", "Sổ tiết kiệm, lịch trả nợ"], ["Bills", "Bank statement, delivery apps", "Fuel, ride apps", "School fees, chemist", "Online orders", "Savings account, loans"])[i], "…"]),
        t("Không nhớ thì ghi “chưa biết”. Đừng đoán, vì cả bảng dựa vào cột này.", "Not sure? Write “unknown”. Do not guess: everything else rests on this column.")) },
    { id: "split", who: "analyse", needs: ["real"], file: t("chia-tien.csv", "plan.csv"), title: t("Chia tiền trong tháng", "The plan for a month"), goal: income ? t(`6 nhóm cộng lại đúng ${m(income)}`, `The 6 groups add up to ${m(income)}`) : t("6 nhóm cộng lại đúng 100%", "The 6 groups add up to 100%"),
      out: table(income ? t(`Chia ${m(income)}`, `Sharing out ${m(income)}`) : t("Chia thu nhập", "Sharing out the income"), t(["Nhóm", "Phần", "Mỗi tháng"], ["Group", "Share", "A month"]), [...rows, [t("Tổng", "Total"), "100%", income ? m(income) : "…"]],
        t("Tỉ lệ này là điểm xuất phát, không phải luật. So với cột “Đã tiêu” rồi chỉnh theo nhà bạn.", "These shares are a start, not a rule. Compare them with “Spent” and adjust.") + (planned ? t(" Phần trăm đã làm tròn.", " Per cents are rounded.") : "")),
      slip: [income ? t(`Cộng lại vượt thu nhập ${m(extra)}`, `Adds up to ${m(extra)} more than you have`) : t("Cộng lại thành 110%", "This adds up to 110%"), wrong, rows[fun]] },
    { id: "week", who: "make1", file: t("so-tuan.csv", "weekly.csv"), title: t("Sổ ghi theo tuần", "Weekly sheet"), goal: t("Đủ 4 tuần, tuần nào cũng có mức chi và ô ghi số thật", "4 weeks, each with a limit and room for the real number"),
      needs: income ? ["split"] : undefined,
      out: table(t("Ăn uống, đi lại, vui chơi", "Food, getting around, fun"), t(["Tuần", "Mức chi", "Đã tiêu", "Còn lại"], ["Week", "Limit", "Spent", "Left"]), [...[1, 2, 3, 4].map((week, i) => [String(week), income ? m(weeks[i]) : "…", "…", "…"]), [t("Tổng", "Total"), income ? m(loose) : "…", "…", "…"]],
        t("Ghi mỗi tối, 2 phút. Tuần này lố thì trừ vào tuần sau, không trừ vào tiền để dành.", "Two minutes each evening. Went over? Take it from next week, not from savings.")) },
    { id: "talk", who: "make2", file: t("cach-giu.md", "how-to-keep-it.md"), title: t("Làm sao để theo được", "How to stick to it"), goal: t("5 việc cụ thể, việc nào cũng biết làm khi nào", "5 things to do, each with a moment to do it"),
      out: text(t("Năm việc nhỏ", "Five small things"), ...t([
        "1. Ngày nhận tiền: chuyển phần để dành đi trước, tiêu phần còn lại.", "2. Ngày 1 hằng tháng: trả hết khoản cố định trong một lần.", "3. Trước khi mua món ngoài kế hoạch: ghi lại, chờ 2 ngày, vẫn cần thì mua.", "4. Cuối mỗi tuần: cả nhà xem sổ 10 phút, chỉ hỏi “tuần sau bớt gì?”, không trách ai.", "5. Cuối tháng: nhóm nào lố 2 tháng liền thì sửa mức chi, đừng cố chịu.",
      ], ["1. On payday: move the savings first, then spend what is left.", "2. On the 1st: pay everything fixed in one go.", "3. Before buying something unplanned: write it down and wait 2 days.", "4. Every weekend: look at the sheet together for 10 minutes. Ask only “what do we cut next week?”", "5. End of the month: a group that ran over twice needs a new limit, not more willpower."]),
      goal ? t(`Mục tiêu: ${m(goal)} mỗi tháng thì sau 12 tháng được ${m(goal * 12)}, chưa tính lãi.`, `Your goal: ${m(goal)} a month is ${m(goal * 12)} after 12 months, before interest.`) : "") },
  ];
  return {
    parts,
    assumed: [pay && given ? t(`${m(given)} mỗi ${/^(?:year|nam)/.test(pay) ? "năm" : "tuần"} là khoảng ${m(income)} mỗi tháng`, `${m(given)} a ${/^(?:year|nam)/.test(pay) ? "year" : "week"} is about ${m(income)} a month`) : income ? t(`${m(income)} là tiền cả nhà có trong một tháng`, `${m(income)} is what you have for one month`) : t("Chưa có thu nhập nên chỉ chia theo phần trăm", "No income given, so this is in per cent"), goal ? t(`${m(goal)} là số muốn để dành mỗi tháng`, `${m(goal)} is what you want to save each month`) : ""],
    summary: p(income ? t(`Trong ${m(income)}, để dành ${m(money[5])} ngay khi nhận tiền. Ăn uống, đi lại và vui chơi được ${m(loose)}, tức khoảng ${m(weeks[0])} mỗi tuần.`, `Out of ${m(income)}, put ${m(money[5])} aside on payday. Food, getting around and fun get ${m(loose)}, about ${m(weeks[0])} a week.`) : t(`Để dành ${goal ? m(goal) : "20%"} ngay khi nhận tiền. Phần ăn uống, đi lại, vui chơi thì theo dõi từng tuần.`, `Put ${goal ? m(goal) : "20%"} aside on payday. Watch food, getting around and fun week by week.`), t("Tuần đầu chỉ cần làm một việc: điền số thật của tháng trước.", "In the first week do one thing: fill in the real numbers of last month.")),
    todo: [t("Điền cột “Đã tiêu”, rồi sửa tỉ lệ cho hợp nhà mình.", "Fill in “Spent”, then change the shares to fit you."), ...(tooMuch ? [t(`Muốn để dành ${m(wish)} thì nhiều hơn số tiền đang có, nên ở đây tính thử 20%.`, `Saving ${m(wish)} is more than there is, so this uses 20%.`)] : []), ...(!income ? [t("Ghi thu nhập mỗi tháng để đổi phần trăm ra tiền.", "Add your monthly income to turn per cent into money.")] : []), t("Đang nợ, hoặc định vay, đầu tư khoản lớn: đây không phải tư vấn tài chính. Hỏi ngân hàng hoặc người có chuyên môn trước.", "In debt, or about to borrow or invest a lot? This is not financial advice. Ask your bank or a debt adviser first.")],
  };
}

function buy(k: Kit): Built {
  const { f, t, m, p } = k;
  const hit = PRODUCT.exec(f.text);
  const item = hit ? f.raw.slice(hit.index, hit.index + hit[0].length) : t("món đồ", "item");
  const total = f.money?.value ?? 0;
  const [money, spare, care] = total ? shareMoney(total, [85, 10, 5]) : [0, 0, 0];
  const computer = /laptop|may tinh|macbook|computer|tablet|ipad/.test(hit?.[0] ?? "");
  const phone = /phone|dien thoai/.test(hit?.[0] ?? "");
  const ride = /^(?:xe|car$|bike|bicycle|scooter|motorbike|o to)/.test(hit?.[0] ?? "");
  const looks = computer ? t(["Bộ nhớ (RAM)", "Màn hình, bàn phím", "Pin dùng thật", "Cân nặng"], ["Memory (RAM)", "Screen, keyboard", "Real battery life", "Weight"]) : phone ? t(["Pin dùng thật", "Ảnh chụp thử", "Dung lượng", "Còn cập nhật mấy năm"], ["Real battery life", "Test photos", "Storage", "Years of updates"]) : t(["Làm tốt việc chính", "Độ bền, bảo hành", ride ? "Tiền xăng hoặc sạc" : "Tiền điện, phụ tùng", "Kích thước"], ["Does the main job", "Lasts, warranty", "Running costs", "Size"]);
  const weights = [30, 25, 20, 10, 15];
  const names = [...looks, t("Giá", "Price")];
  const [a, b] = [[8, 6, 9, 7, 6], [7, 8, 4, 8, 8]];
  const score = (marks: number[]) => marks.reduce((all, mark, i) => all + (mark * weights[i]) / 10, 0);
  const [one, two] = [score(a), score(b)].map((value) => k.n(value));
  const right = [t("Tổng", "Total"), "100", one, two];
  const parts: Piece[] = [
    { id: "need", who: "gather", file: t("nhu-cau.csv", "needs.csv"), title: t("Cần gì ở món này", "What you need it for"), goal: t("6 câu, câu nào cũng có chỗ trả lời và cho biết ảnh hưởng tới lựa chọn nào", "6 questions, each with room for an answer and what it decides"),
      out: table(t("Trả lời trước khi xem hàng", "Answer before you look at any"), t(["Câu hỏi", "Trả lời", "Quyết định điều gì"], ["Question", "Answer", "What it decides"]), t([
        ["Dùng vào việc gì nhiều nhất?", "…", computer ? "Cấu hình, màn hình" : "Tính năng bắt buộc"], ["Ai dùng, mỗi ngày mấy tiếng?", "…", "Độ bền, pin"], ["Dùng ở đâu, có mang đi không?", "…", "Kích thước, cân nặng"], ["Cái đang dùng khó chịu ở điểm nào?", "…", "Điểm chấm cao nhất"], ["Dùng trong mấy năm?", "…", "Bảo hành, sửa chữa"], ["Mua cũ có được không?", "…", "Nơi mua, cách kiểm tra"],
      ], [
        ["What is it mostly for?", "…", computer ? "Speed, screen" : "Must-have features"], ["Who uses it, how many hours a day?", "…", "Battery, how sturdy"], ["Where? Does it travel?", "…", "Size and weight"], ["What annoys you about the old one?", "…", "What scores highest"], ["For how many years?", "…", "Warranty and repairs"], ["Is second-hand fine?", "…", "Where to buy, what to test"],
      ])) },
    { id: "score", who: "analyse", needs: ["need"], file: t("cham-diem.csv", "score.csv"), title: t("Bảng chấm điểm", "Score sheet"), goal: t("Trọng số cộng lại đúng 100, tổng điểm tính lại vẫn khớp", "The weights add up to 100 and the totals are right when added again"),
      out: table(t("Chấm từ 1 đến 10 (điểm ví dụ)", "Marks from 1 to 10 (example marks)"), t(["Tiêu chí", "Trọng số", "Máy A", "Máy B"], ["What counts", "Weight", "A", "B"]).map((head) => (computer || phone ? head : head.replace("Máy", "Món"))), [...names.map((name, i) => [name, String(weights[i]), String(a[i]), String(b[i])]), right],
        t("Điểm A, B chỉ là ví dụ để bạn thấy cách tính: điểm × trọng số ÷ 10, rồi cộng lại. Xóa đi và chấm món thật.", "The marks for A and B only show the sum: mark × weight ÷ 10, added up. Replace them with real ones.")),
      slip: [t(`A được ${one}, ghi ${k.n(score(a) - 10)} là chọn nhầm B`, `A adds up to ${one}. With ${k.n(score(a) - 10)} the wrong one wins`), [right[0], "100", k.n(score(a) - 10), two], right] },
    { id: "money", who: "make1", file: t("tien.csv", "money.csv"), title: t("Chi hết bao nhiêu", "What it really costs"), goal: total ? t(`Cộng cả phụ kiện vẫn đúng ${m(total)}`, `With everything added it is ${m(total)}`) : t("Có đủ 3 khoản, không chỉ giá trên kệ", "Has all 3 costs, not only the price tag"),
      out: table(t("Giá trên kệ chưa phải là hết", "The price tag is not all"), t(["Khoản", "Phần", total ? "Tối đa" : "Tiền"], ["For", "Share", total ? "At most" : "Money"]), [[item, "85%", total ? m(money) : "…"], [t("Phụ kiện, lắp đặt", "Accessories, setup"), "10%", total ? m(spare) : "…"], [t("Sửa chữa, bảo hành thêm", "Repairs, longer warranty"), "5%", total ? m(care) : "…"], [t("Tổng", "Total"), "100%", total ? m(total) : "…"]], t("Tỉ lệ là gợi ý. Món nào không cần phụ kiện thì dồn cho giá máy.", "The shares are a suggestion. No accessories needed? Spend it on the thing itself.")) },
    { id: "seller", who: "make2", file: t("hoi-nguoi-ban.md", "ask-the-seller.md"), title: t("Hỏi người bán, thử tại chỗ", "Ask and test before paying"), goal: t("5 câu gửi được ngay và 4 việc thử trước khi trả tiền", "5 questions ready to send and 4 tests before you pay"),
      out: text(t("Hỏi trước, thử rồi mới trả tiền", "Ask first, test, then pay"), t(`“Chào shop, mình cần mua ${item}. Shop cho mình hỏi: (1) giá cuối cùng đã gồm thuế, giao hàng chưa? (2) hàng mới hay đã qua sử dụng? (3) bảo hành bao lâu, ở đâu? (4) lỗi thì đổi trong mấy ngày? (5) ${ride ? "giấy tờ xe đủ không, sang tên thế nào" : "trong hộp có những gì"}?”`, `“Hello, I am looking at this ${item}. (1) Is that the final price with tax and delivery? (2) New or used? (3) How long is the warranty, and who does it? (4) How many days to return a faulty one? (5) ${ride ? "Are the papers complete, and how is it put in my name" : "What is in the box"}?”`),
        t("Trước khi trả tiền:", "Before you pay:"), ...(computer || phone ? t(["□ Số máy trên hộp, trên thân và trong phần cài đặt giống nhau", "□ Sạc, loa, camera, wifi đều chạy", "□ Màn hình trắng không có điểm lạ", "□ Hóa đơn ghi đúng tên máy, số máy và ngày"], ["□ Serial number on the box, the body and in settings is the same", "□ Charging, speakers, camera and wifi work", "□ No odd spots on a white screen", "□ The receipt has the model, serial number and date"]) : t(["□ Đúng mẫu ghi trên hóa đơn", "□ Bật thử, chạy đủ một lượt", "□ Không móp, nứt, tiếng lạ", "□ Có phiếu bảo hành ghi ngày"], ["□ The model matches the receipt", "□ Switch it on and run it once", "□ No dents, cracks or odd noise", "□ A warranty card with the date"]))) },
  ];
  return {
    parts,
    assumed: [total ? t(`${m(total)} là mức cao nhất cho tất cả`, `${m(total)} is the most you want to spend in all`) : t("Chưa có mức chi nên cột tiền để trống", "No budget given, so the money column is empty"), t("Còn 2 món cuối để so, có thêm thì chép thêm cột", "Two finalists to compare. Copy a column for more")],
    summary: p(total ? t(`Tìm ${item} giá tối đa ${m(money)}, để ${m(spare + care)} cho phụ kiện và sửa chữa.`, `Look for a ${item} up to ${m(money)}, and keep ${m(spare + care)} for accessories and repairs.`) : t(`Trả lời 6 câu về nhu cầu trước, rồi mới xem ${item} nào.`, "Answer the 6 questions first, then look at models."), t("Chọn 2 món cuối cùng, chấm bằng một bảng điểm giống nhau, rồi nhắn 5 câu cho người bán.", "Pick two finalists, mark both on the same sheet, then send the seller the 5 questions.")),
    todo: [t("Thay điểm ví dụ bằng điểm của món thật. Ở đây không gợi ý hãng nào.", "Replace the example marks with your own. No brand is recommended here."), t("Trọng số là của bạn: điều gì khó chịu nhất ở cái cũ thì cho điểm cao nhất.", "The weights are yours: whatever annoyed you most should weigh most.")],
  };
}
export const LIFE = { party, move, trip, event, budget, buy };
