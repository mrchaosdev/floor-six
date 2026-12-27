import type { Lang } from "@/team/jobs";
import type { OwnPlan, OwnType } from "@/team/own";
import type { Kind } from "@/team/staff";

/** What a part is, and which parts before it, counted from 1, it has to wait for. */
type Shape = [kind: Kind, type: OwnType, ...needs: number[]];
type Words = [name: string, ask: string, ...parts: [title: string, goal: string][]];

/** Ten plans to take and make your own. Both languages share the shape, so they cannot drift apart. */
const PLANS: { shape: Shape[]; vi: Words; en: Words }[] = [
  { shape: [["gather", "table"], ["analyse", "table"], ["make", "text", 1], ["make", "text", 1, 2]],
    vi: ["Thuyết trình", "Bài thuyết trình 10 phút về một chủ đề", ["Bằng chứng", "Đủ 5 dòng, dòng nào cũng có số liệu, nguồn và ngày"], ["Dàn bài", "5 phần, cộng lại đúng 10 phút"], ["Ba lý do", "3 lý do, mỗi lý do dựa vào một dòng bằng chứng"], ["Lời nói", "Mở và kết dưới 60 chữ, có 4 câu trả lời sẵn"]],
    en: ["Give a talk", "A 10 minute talk about one topic", ["Proof", "5 lines, each with a number, a source and a date"], ["Outline", "5 sections that add up to 10 minutes"], ["Three reasons", "3 reasons, each resting on one line of proof"], ["What to say", "Opening and ending under 60 words, and 4 answers ready"]] },
  { shape: [["gather", "table"], ["analyse", "table", 1], ["make", "table", 1], ["make", "text"]],
    vi: ["Đi chơi", "Chuyến đi 3 ngày 2 đêm cho 4 người", ["Nơi nên ghé", "Đủ 8 nơi, ghi rõ giờ mở cửa, giá và địa chỉ"], ["Tiền chuyến đi", "5 khoản, cộng lại không vượt mức chi"], ["Lịch từng ngày", "3 ngày, mỗi buổi không quá một nơi chính"], ["Đồ mang theo", "12 món, chia theo người mang"]],
    en: ["A short trip", "A trip of 3 days and 2 nights for 4 people", ["Places to see", "8 places, each with opening hours, price and address"], ["What it costs", "5 costs that stay within the budget"], ["Day by day", "3 days, never more than one main place at a time"], ["Packing list", "12 things, each with who brings it"]] },
  { shape: [["gather", "table"], ["analyse", "table", 1], ["gather", "table"], ["make", "poster"], ["make", "table", 1]],
    vi: ["Mở quán", "Kế hoạch mở một quán nước nhỏ", ["Chỗ thuê", "Đủ 5 chỗ, ghi rõ địa chỉ, giá và diện tích"], ["Hòa vốn", "Ra số ly phải bán mỗi ngày, có phép tính"], ["Giấy tờ phải hỏi", "6 câu hỏi, câu nào cũng ghi hỏi ở đâu"], ["Bảng khai trương", "Có ngày, giờ, địa chỉ và một món để nhớ"], ["Bốn tuần đầu", "4 tuần, tuần nào cũng có việc và người làm"]],
    en: ["Open a shop", "A plan to open a small drinks shop", ["Places to rent", "5 places, each with address, price and size"], ["Break-even", "Says how many drinks to sell a day, with the sum"], ["Permits to ask about", "6 questions, each with who to ask"], ["Opening poster", "Has the day, the time, the address and one drink to remember"], ["First four weeks", "4 weeks, each with the work and who does it"]] },
  { shape: [["gather", "table"], ["analyse", "table", 1], ["make", "table"], ["make", "text", 1]],
    vi: ["Ôn thi", "Kế hoạch ôn thi trong 4 tuần", ["Phần còn yếu", "Đủ 6 phần, ghi rõ điểm bây giờ và điểm cần đạt"], ["Lịch 4 tuần", "4 tuần, phần yếu nhất có nhiều giờ nhất"], ["Một buổi học", "4 việc, cộng lại đúng 60 phút"], ["Câu tự hỏi", "10 câu hỏi về phần yếu nhất, có đáp án"]],
    en: ["Study for an exam", "A plan to study for an exam in 4 weeks", ["Weak spots", "6 topics, each with the mark now and the mark needed"], ["Four weeks", "4 weeks, with most hours for the weakest topic"], ["One session", "4 steps that add up to 60 minutes"], ["Questions to try", "10 questions on the weakest topic, with answers"]] },
  { shape: [["gather", "table"], ["analyse", "table"], ["make", "text"], ["make", "table", 1]],
    vi: ["Chuyển nhà", "Chuyển nhà gọn trong một ngày", ["Đồ mang đi", "Đủ 5 khu trong nhà, ghi rõ số thùng"], ["Mốc thời gian", "8 mốc từ 4 tuần trước, điện nước chỉ cắt sau ngày chuyển"], ["Tin nhắn báo", "2 tin gửi được ngay, có ngày và địa chỉ mới"], ["Hỏi giá 3 bên", "6 câu hỏi giống nhau cho cả 3 bên"]],
    en: ["Move house", "Move house in one day", ["What comes along", "5 areas of the home, each with a number of boxes"], ["Countdown", "8 steps from 4 weeks before, and power is cut only after the move"], ["Messages", "2 messages ready to send, with the day and the new address"], ["Ask three movers", "The same 6 questions for all 3 movers"]] },
  { shape: [["gather", "table"], ["analyse", "table"], ["make", "text", 1], ["make", "poster"]],
    vi: ["Đăng bài", "Bài đăng một tháng cho cửa hàng", ["Khách hay hỏi", "10 câu, chép đúng lời khách"], ["Lịch đăng", "12 bài, chia đều cho 4 tuần"], ["Bốn bài đầu", "4 bài, bài nào cũng trả lời một câu khách hỏi"], ["Hình ưu đãi", "Có tên món, giá và ngày hết hạn"]],
    en: ["Posts for a month", "A month of posts for a shop", ["What customers ask", "10 questions in the words of the customer"], ["Calendar", "12 posts, shared evenly over 4 weeks"], ["First four posts", "4 posts, each answering one question"], ["Offer poster", "Has the item, the price and the last day"]] },
  { shape: [["gather", "table"], ["make", "text", 1], ["analyse", "table", 1], ["make", "text"]],
    vi: ["Tuyển người", "Tuyển một nhân viên cho cửa hàng", ["Việc phải làm", "Đủ 6 việc, ghi rõ giờ và người chỉ việc"], ["Tin tuyển", "Có lương, giờ làm, nơi làm và hạn nộp"], ["Bảng chấm", "5 điểm để so, trọng số cộng lại đúng 100"], ["Câu phỏng vấn", "6 câu, ai cũng được hỏi như nhau"]],
    en: ["Hire someone", "Hire one person for the shop", ["The work", "6 tasks, each with hours and who shows it"], ["Job post", "Has the pay, the hours, the place and the last day to apply"], ["Score sheet", "5 points to compare, with weights that add up to 100"], ["Interview", "6 questions, the same for everybody"]] },
  { shape: [["gather", "table"], ["make", "text", 1], ["make", "page", 1], ["analyse", "table"]],
    vi: ["Trang web", "Trang web một trang cho tiệm cắt tóc", ["Thứ cần gom", "8 thứ, thứ nào cũng ghi ai gửi"], ["Chữ trên trang", "Câu đầu nói rõ làm gì, cho ai, ở đâu"], ["Trang chủ", "Có 3 dịch vụ kèm giá và một nút đặt lịch"], ["Thử trước khi mở", "7 bước, bước nào cũng thấy được là đạt hay không"]],
    en: ["Web page", "A one-page website for a hair salon", ["What to collect", "8 things, each with who sends it"], ["Words on the page", "The first line says what, for whom and where"], ["Home page", "Has 3 services with prices and one button to book"], ["Test it", "7 tests, each clearly passed or not"]] },
  { shape: [["gather", "table"], ["analyse", "table", 1], ["make", "text"]],
    vi: ["Chọn đồ để mua", "Chọn một laptop trong tầm giá", ["Máy đang bán", "Đủ 6 máy, ghi rõ giá, pin và cân nặng"], ["Bảng chấm điểm", "5 điểm để so, trọng số cộng lại đúng 100"], ["Hỏi người bán", "5 câu hỏi và 4 việc thử trước khi trả tiền"]],
    en: ["Choose what to buy", "Choose a laptop within the budget", ["Laptops on sale", "6 laptops, each with price, battery and weight"], ["Score sheet", "5 points to compare, with weights that add up to 100"], ["Ask the seller", "5 questions and 4 tests before you pay"]] },
  { shape: [["gather", "table"], ["analyse", "table", 1], ["make", "table"], ["make", "text"]],
    vi: ["Dã ngoại cho lớp", "Buổi dã ngoại cho 30 học sinh", ["Nơi đi", "Đủ 4 nơi, ghi rõ giá, giờ mở cửa và chỗ trú mưa"], ["Chi phí", "5 khoản, có số tiền cho mỗi học sinh"], ["Chương trình", "8 mốc giờ, điểm danh 3 lần"], ["Thư gửi phụ huynh", "Có ngày, giờ, số tiền, đồ mang theo và số để gọi"]],
    en: ["Class trip", "A day out for 30 pupils", ["Where to go", "4 places, each with price, opening hours and shelter from rain"], ["The money", "5 costs, with the amount for each pupil"], ["Programme", "8 times of day, with 3 head counts"], ["Letter to parents", "Has the day, the time, the cost, what to bring and a number to call"]] },
];

export type Template = { name: string; plan: OwnPlan };
export const templates = (lang: Lang): Template[] => PLANS.map(({ shape, [lang]: [name, ask, ...parts] }) => ({
  name, plan: { ask, parts: parts.map(([title, goal], i) => { const [kind, type, ...needs] = shape[i]; return { id: `own-${i + 1}`, title, goal, kind, type, needs: needs.map((n) => `own-${n}`) }; }) },
}));
export const TAKE: Record<Lang, string> = { vi: "Lấy một kế hoạch có sẵn rồi sửa", en: "Take a ready-made plan and change it" };
