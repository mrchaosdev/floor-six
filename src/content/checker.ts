import type { Lang } from "../team/jobs";

/** One round of the checking game. `wrong` is the line of the draft with the slip, or null when there is none; `source` is the line that settles it. */
export type Round = { name: string; source: [string, string[]]; draft: [string, string[]]; wrong: number | null; proof: number | null; why: string };

export type CheckerWords = {
  title: string; intro: string; source: string; draft: string; tap: string; none: string; show: string; matches: string; slipThere: string; right: string; shown: string;
  next: string; finish: string; again: string; round: (n: number, of: number) => string; score: (n: number, of: number) => string; lesson: string; copy: string; copied: string; copyFailed: string; prompt: string; rounds: Round[];
};

const EN: CheckerWords = {
  title: "Now you check the work", intro: "Someone wrote a draft from a note. Does every line match the note? Tap the line that does not.",
  source: "What was asked", draft: "The draft", tap: "Tap the wrong line", none: "Nothing is wrong", show: "Show me",
  matches: "That line matches the note. Look again.", slipThere: "There is a slip. Compare each line with the note.", right: "Found it.", shown: "Here it is.",
  next: "Next one", finish: "See how you did", again: "Play again", round: (n, of) => `${n} of ${of}`, score: (n, of) => `You got ${n} of ${of} right the first time`,
  lesson: "Every draft read well. You only found the slips by going back to the note. That is why the checker is someone who did not write the draft, and why it always gets the source.",
  copy: "Copy a checking prompt", copied: "Copied. Paste it into a new chat, then add your source and your draft.", copyFailed: "The browser did not allow copying. Select the text and copy it yourself.",
  prompt: "You check work that somebody else made. You did not write it.\n\nCompare the draft with the source, line by line. Look at every number, date, name, price and promise.\nFor each problem, quote the line in the draft, quote the line in the source, and say what should change.\nIf the draft says something the source does not mention, report it as not backed up.\nIf everything matches, say so. Do not invent problems, and do not rewrite the draft.\n\nSOURCE:\n[paste here]\n\nDRAFT:\n[paste here]",
  rounds: [
    { name: "A poster", source: ["Note from the baker", ["We open on Saturday", "From 8 in the morning", "22 Sample Street", "Sesame buns are $2"]], draft: ["Poster", ["Warm buns this Saturday", "Doors open at 9 am", "Sesame bun, $2", "Find us at 22 Sample Street"]], wrong: 1, proof: 1, why: "The baker said 8. With this poster, everybody comes an hour late." },
    { name: "A price list", source: ["Prices", ["Chairs: $12 each, 10 needed", "Tables: $30 each, 4 needed", "Delivery: $20"]], draft: ["Quote", ["10 chairs, $120", "4 tables, $120", "Delivery, $20", "Total: $240"]], wrong: 3, proof: 2, why: "120 + 120 + 20 is 260. The delivery was listed but never added. AI often gets the parts right and the total wrong, so add it up again." },
    { name: "A message to a customer", source: ["Order 118", ["Paid on Monday", "Leaves the shop on Wednesday", "Takes 2 to 3 days"]], draft: ["Message", ["Thanks, we got your payment on Monday.", "Your parcel leaves on Wednesday.", "It takes 2 to 3 days to reach you.", "If it is late, we refund you in full."]], wrong: 3, proof: null, why: "Nobody promised a refund. It sounds kind and it is not in the note, so it was made up. This is the slip that costs money." },
    { name: "A trip", source: ["What the family wants", ["Two adults, one child", "Leave Friday evening, back Sunday", "No spicy food", "At most $300"]], draft: ["Plan", ["For two adults and a child", "Friday evening to Sunday", "Dinner on Saturday: noodle soup, not spicy", "Expected cost: $280"]], wrong: null, proof: null, why: "Everything matches, and $280 is under $300. A good checker can also say it is fine. One that always finds something wastes everybody's time." },
  ],
};

const VI: CheckerWords = {
  title: "Giờ bạn làm người kiểm tra", intro: "Có người viết bản nháp từ một ghi chú. Dòng nào cũng khớp với ghi chú chứ? Bấm vào dòng bị sai.",
  source: "Yêu cầu ban đầu", draft: "Bản nháp", tap: "Bấm vào dòng sai", none: "Không có gì sai", show: "Chỉ cho mình",
  matches: "Dòng này khớp với ghi chú. Bạn xem lại nhé.", slipThere: "Có một chỗ sai đấy. So từng dòng với ghi chú nhé.", right: "Đúng rồi.", shown: "Đây nhé.",
  next: "Bài tiếp theo", finish: "Xem kết quả", again: "Chơi lại", round: (n, of) => `${n} trên ${of}`, score: (n, of) => `Bạn đúng ngay lần đầu ${n} trên ${of} bài`,
  lesson: "Bản nháp nào đọc cũng xuôi tai. Bạn chỉ thấy lỗi khi quay lại so với ghi chú. Vì vậy người kiểm tra phải là người không viết bản nháp, và luôn phải có bản gốc trong tay.",
  copy: "Chép câu lệnh kiểm tra", copied: "Đã chép. Mở một đoạn chat mới, dán vào, rồi thêm bản gốc và bản nháp của bạn.", copyFailed: "Trình duyệt không cho chép. Bạn bôi đen đoạn chữ rồi tự chép nhé.",
  prompt: "Bạn kiểm tra bài do người khác làm. Bạn không phải người viết bài này.\n\nSo bản nháp với bản gốc, từng dòng một. Xem kỹ mọi con số, ngày giờ, tên, giá tiền và lời hứa.\nVới mỗi lỗi, chép lại dòng trong bản nháp, dòng trong bản gốc, rồi nói cần sửa thành gì.\nNếu bản nháp có điều mà bản gốc không nhắc tới, ghi là chưa có căn cứ.\nNếu mọi thứ đều khớp thì nói là khớp. Đừng bịa ra lỗi và đừng viết lại bản nháp.\n\nBẢN GỐC:\n[dán vào đây]\n\nBẢN NHÁP:\n[dán vào đây]",
  rounds: [
    { name: "Tấm poster", source: ["Ghi chú của chủ tiệm", ["Khai trương thứ Bảy", "Từ 8 giờ sáng", "Số 22 phố Mẫu", "Bánh mè 15.000 đ"]], draft: ["Poster", ["Bánh nóng thứ Bảy này", "Mở cửa lúc 9 giờ sáng", "Bánh mè 15.000 đ", "Ghé số 22 phố Mẫu"]], wrong: 1, proof: 1, why: "Chủ tiệm nói 8 giờ. In poster này thì khách nào cũng tới trễ một tiếng." },
    { name: "Bảng báo giá", source: ["Giá thuê", ["Ghế: 10.000 đ một cái, cần 30 cái", "Bàn: 50.000 đ một cái, cần 4 cái", "Phí chở: 100.000 đ"]], draft: ["Báo giá", ["30 ghế: 300.000 đ", "4 bàn: 200.000 đ", "Phí chở: 100.000 đ", "Tổng cộng: 500.000 đ"]], wrong: 3, proof: 2, why: "300 + 200 + 100 là 600 nghìn. Phí chở có ghi mà quên cộng. AI hay làm đúng từng phần rồi cộng sai, nên bạn cứ cộng lại một lần." },
    { name: "Tin nhắn cho khách", source: ["Đơn 118", ["Khách trả tiền hôm thứ Hai", "Thứ Tư gửi hàng", "Đi đường 2 đến 3 ngày"]], draft: ["Tin nhắn", ["Dạ shop đã nhận tiền hôm thứ Hai.", "Thứ Tư shop gửi hàng cho mình.", "Hàng đi khoảng 2 đến 3 ngày ạ.", "Nếu trễ, shop hoàn lại toàn bộ tiền."]], wrong: 3, proof: null, why: "Không ai hứa hoàn tiền cả. Câu này nghe tử tế nhưng ghi chú không có, tức là AI tự bịa. Lỗi kiểu này mới tốn tiền." },
    { name: "Chuyến đi chơi", source: ["Gia đình muốn", ["Hai người lớn, một bé", "Đi tối thứ Sáu, về Chủ nhật", "Không ăn cay", "Tối đa 5 triệu"]], draft: ["Kế hoạch", ["Cho hai người lớn và một bé", "Từ tối thứ Sáu đến Chủ nhật", "Tối thứ Bảy ăn phở, không cay", "Dự kiến hết 4,6 triệu"]], wrong: null, proof: null, why: "Mọi thứ đều khớp, 4,6 triệu vẫn dưới 5 triệu. Người kiểm tra giỏi cũng biết nói là ổn. Lúc nào cũng cố tìm ra lỗi thì chỉ làm mất thời gian của cả đội." },
  ],
};

export const checker = (lang: Lang) => (lang === "vi" ? VI : EN);
