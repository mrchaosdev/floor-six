import type { Lang } from "@/team/jobs";

/** What came of a choice: extra minutes, extra calls to a model, and mistakes that reach the customer. Made-up numbers, in proportion to each other. */
export type After = { minutes: number; calls: number; slips: number };
export type Way = { act: string; after: After; then: string };
/** Something that goes wrong in a team. `best` is the way that costs least in the end, `rule` what to remember. */
export type Mishap = { id: "invented" | "overwritten" | "vague" | "money"; title: string; scene: string; paper: [name: string, lines: string[]]; /** The line of the paper to look at. */ look: number; ways: Way[]; best: number; rule: string };
export type MishapWords = {
  title: string; intro: string; what: string; minutes: (n: number) => string; calls: (n: number) => string; slips: (n: number) => string;
  good: string; bad: string; rule: string; again: string; note: string; cases: Mishap[];
};

const after = (minutes: number, calls: number, slips: number): After => ({ minutes, calls, slips });
/** The same in both languages, so nobody gets another lesson. */
const SAME = {
  invented: { look: 1, best: 1, after: [after(0, 0, 1), after(2, 1, 0), after(2, 1, 1)] },
  overwritten: { look: 2, best: 2, after: [after(0, 0, 1), after(10, 2, 1), after(4, 2, 0)] },
  vague: { look: 0, best: 0, after: [after(1, 1, 0), after(12, 5, 1), after(6, 6, 1)] },
  money: { look: 2, best: 1, after: [after(3, 1, 1), after(4, 2, 0), after(15, 5, 1)] },
} as const;
type Told = Omit<Mishap, "look" | "best" | "ways"> & { ways: [act: string, then: string][] };
const withCosts = (told: Told[]): Mishap[] => told.map((one) => ({ ...one, look: SAME[one.id].look, best: SAME[one.id].best, ways: one.ways.map(([act, then], i) => ({ act, then, after: SAME[one.id].after[i] })) }));

const EN: MishapWords = {
  title: "When it goes wrong", intro: "Every team has days like these. Choose what you would do and see what comes of it. Try the other ways too, it costs nothing here.",
  what: "What do you do?", minutes: (n) => (n ? `${n} more ${n === 1 ? "minute" : "minutes"}` : "no extra time"), calls: (n) => (n ? `${n} more ${n === 1 ? "call" : "calls"}` : "no extra calls"), slips: (n) => (n ? "mistake reaches the customer" : "nothing wrong goes out"),
  good: "That works.", bad: "That costs you later.", rule: "Remember", again: "Start again", note: "The minutes and calls are examples, to compare the ways with each other.",
  cases: withCosts([
    { id: "invented", title: "A number from nowhere", scene: "{gather} collected facts about your noodle shop. One number looks great, but your notes say nothing about it.", paper: ["facts.md", ["Open since 2019", "92% of guests are happy", "8 dishes on the menu"]], ways: [
      ["Keep it, it looks good", "It goes on the poster. A guest asks who counted that, and nobody knows."],
      ["Ask where it comes from. No source, no number", "{gather} has no source and takes it out. The sheet is shorter, and everything on it is true."],
      ["Ask for it to sound more certain", "Now it says “A survey shows that 92%…”. There was no survey. The same mistake, only harder to see."],
    ], rule: "A number without a source is a guess. Asking for more confidence does not make it true." },
    { id: "overwritten", title: "Two people, one file", scene: "{make1} wrote the prices, {make2} the descriptions, both in the same file. {make2} saved last.", paper: ["menu.md", ["Beef noodles, slow-cooked broth", "Spring rolls, fried to order", "Price: (empty)"]], ways: [
      ["Take the file that was saved last", "The menu goes to print without a single price."],
      ["Let both do it again in the same file", "Whoever saves last wins again. This time the descriptions are gone."],
      ["One file each, and one person puts them together", "Nothing can be overwritten any more, and the menu has both."],
    ], rule: "One file, one owner. Only one person puts the parts together." },
    { id: "vague", title: "A request that says too little", scene: "This is all the team got. Five people are ready to start.", paper: ["The request", ["“Make me a poster, a nice one”"]], ways: [
      ["Ask one question first: what for, which day, where?", "One minute later the team knows it is a sale on Saturday, and makes one poster that fits."],
      ["Let the team guess", "They make a lovely poster for an opening. It was meant for a sale, so everybody starts over."],
      ["Order three posters to be safe", "Three nice posters, and not one has the day or the address. Nobody knew them."],
    ], rule: "Ask before the work, all in one go. Guessing three times is still guessing." },
    { id: "money", title: "The money runs out halfway", scene: "You set a limit of $1. Three of five parts are done, the poster and the summary are missing.", paper: ["The bill", ["Limit: $1.00", "Spent: $0.80, 3 parts done", "Still to do: 2 parts, about $0.15 each"]], ways: [
      ["Go on and see how far it gets", "The poster gets done. The money ends in the middle of the summary, and half a summary is no use to anybody."],
      ["Keep what is done, and give the rest to a smaller model", "The three parts stay. A small model does the other two for a few cents, and the checker still reads them."],
      ["Delete everything and start over with a cheap model", "You throw away $0.80 of finished work. The rest does not pay for all five parts."],
    ], rule: "What is done is paid for, so keep it. Then decide what the rest is worth." },
  ]),
};
const VI: MishapWords = {
  title: "Khi có chuyện", intro: "Đội nào cũng có lúc như vầy. Bạn chọn cách xử lý rồi xem chuyện gì xảy ra. Thử luôn mấy cách kia đi, ở đây không mất gì.",
  what: "Bạn làm gì?", minutes: (n) => (n ? `thêm ${n} phút` : "không mất thêm giờ"), calls: (n) => (n ? `thêm ${n} lượt gọi AI` : "không gọi thêm lượt nào"), slips: (n) => (n ? "lỗi tới tay khách" : "không lỗi nào lọt ra"),
  good: "Ổn rồi.", bad: "Cách này trả giá sau.", rule: "Nhớ lấy", again: "Làm lại", note: "Số phút và số lượt gọi là ví dụ, để so các cách với nhau.",
  cases: withCosts([
    { id: "invented", title: "Con số từ trên trời", scene: "{gather} gom thông tin về quán phở của bạn. Có một con số rất đẹp, mà ghi chú của bạn không hề nhắc tới.", paper: ["thong-tin.md", ["Mở quán từ năm 2019", "92% khách hài lòng", "Thực đơn có 8 món"]], ways: [
      ["Để vậy, số đẹp mà", "Nó lên poster luôn. Khách hỏi ai đếm ra số đó, không ai trả lời được."],
      ["Hỏi số này lấy ở đâu, không có nguồn thì bỏ", "{gather} không có nguồn nên bỏ ra. Tờ giấy ngắn hơn, nhưng dòng nào cũng thật."],
      ["Bảo viết lại cho chắc chắn hơn", "Giờ nó thành “Theo khảo sát, 92%…”. Làm gì có khảo sát nào. Vẫn lỗi cũ, chỉ khó thấy hơn."],
    ], rule: "Số không có nguồn là số đoán. Bắt AI nói chắc hơn không làm nó đúng hơn." },
    { id: "overwritten", title: "Hai người, một file", scene: "{make1} ghi giá, {make2} viết mô tả món, cả hai cùng ghi vào một file. {make2} lưu sau cùng.", paper: ["thuc-don.md", ["Phở bò, nước dùng hầm kỹ", "Chả giò, gọi mới chiên", "Giá: (trống)"]], ways: [
      ["Lấy bản lưu sau cùng", "Thực đơn đem đi in mà không món nào có giá."],
      ["Cho cả hai làm lại, vẫn chung một file", "Ai lưu sau lại thắng. Lần này tới phần mô tả bay mất."],
      ["Mỗi người một file, rồi một người ghép lại", "Không ai ghi đè ai được nữa, thực đơn có đủ cả hai phần."],
    ], rule: "Một file một chủ. Chỉ một người ghép các phần lại." },
    { id: "vague", title: "Đề quá mơ hồ", scene: "Cả đội chỉ nhận được đúng câu này. Năm người đang chờ bắt tay vào làm.", paper: ["Đề bài", ["“Làm cho tôi cái poster, đẹp vào”"]], ways: [
      ["Hỏi trước một câu: dịp gì, ngày nào, ở đâu?", "Một phút sau cả đội biết là giảm giá thứ Bảy, và làm một tấm đúng ý."],
      ["Để cả đội tự đoán", "Ra một tấm poster khai trương rất đẹp. Khách lại cần poster giảm giá, cả đội làm lại từ đầu."],
      ["Làm ba tấm khác nhau cho chắc", "Ba tấm đều đẹp, mà không tấm nào có ngày với địa chỉ. Có ai biết đâu mà ghi."],
    ], rule: "Hỏi trước khi làm, hỏi gộp một lần. Đoán ba lần thì vẫn là đoán." },
    { id: "money", title: "Hết tiền giữa chừng", scene: "Bạn đặt mức 20.000 đ. Năm phần đã xong ba, còn poster và bản tóm tắt.", paper: ["Hóa đơn", ["Mức tối đa: 20.000 đ", "Đã tiêu: 16.000 đ, xong 3 phần", "Còn 2 phần, mỗi phần chừng 3.000 đ"]], ways: [
      ["Chạy tiếp, tới đâu hay tới đó", "Poster xong. Đang viết tóm tắt thì hết tiền, mà nửa bản tóm tắt thì không dùng được."],
      ["Giữ phần đã xong, phần còn lại giao model nhỏ hơn", "Ba phần cũ còn nguyên. Model nhỏ làm nốt hai phần, tốn vài trăm đồng, và vẫn có người kiểm tra."],
      ["Xóa hết, làm lại từ đầu bằng model rẻ", "Bạn vứt đi 16.000 đ tiền bài đã xong. Số còn lại không đủ làm lại cả năm phần."],
    ], rule: "Phần đã xong là phần đã trả tiền, cứ giữ lấy. Rồi mới tính phần còn lại đáng bao nhiêu." },
  ]),
};
export const mishap = (lang: Lang) => (lang === "vi" ? VI : EN);
