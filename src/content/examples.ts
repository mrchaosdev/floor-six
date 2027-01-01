import type { Lang } from "@/team/jobs";
import type { LibraryKind } from "@/team/library/match";

/** One job of every kind there is, in the order of `groups` in the words of the work section. */
const VI: [LibraryKind, string][][] = [
  [["study", "Ôn thi IELTS trong 2 tháng"], ["read", "Đọc 12 cuốn sách trong một năm"], ["report", "Làm bài thuyết trình 10 phút"], ["school", "Tổ chức họp phụ huynh cho 40 người"]],
  [["menu", "Thực đơn cả tuần cho gia đình 4 người"], ["rent", "Thuê nhà cho 3 người, 6 triệu mỗi tháng"], ["move", "Chuyển nhà cuối tháng này"], ["repair", "Sửa nhà trước Tết, 80 triệu"], ["budget", "Chia lương 12 triệu cho cả tháng"], ["debt", "Trả hết nợ 50 triệu trong 12 tháng"], ["health", "Đi khám sức khỏe định kỳ"], ["baby", "Chuẩn bị đón em bé, 20 triệu"], ["buy", "Mua laptop dưới 15 triệu"]],
  [["shop", "Mở quán cà phê nhỏ, vốn 80 triệu"], ["social", "Lịch đăng Facebook cho tiệm hoa"], ["website", "Làm website cho quán cà phê"], ["sell", "Bán đồ cũ trong nhà"]],
  [["cv", "Xin việc nhân viên văn phòng"], ["letter", "Viết email từ chối khách hàng"], ["quotes", "So sánh 3 báo giá"], ["hire", "Tuyển nhân viên bán hàng"], ["event", "Team building cho 15 người, 10 triệu"]],
  [["party", "Tổ chức sinh nhật cho 20 người, 5 triệu"], ["trip", "Đi Đà Lạt 3 ngày, 2 người, 4 triệu"], ["tet", "Mua quà Tết cho 10 người, 5 triệu"]],
];
const EN: [LibraryKind, string][][] = [
  [["study", "Study for a driving test in 3 weeks"], ["read", "Read 12 books in one year"], ["report", "Prepare a 10 minute presentation"], ["school", "Plan a parents' meeting for 40 people"]],
  [["menu", "A weekly menu for a family of 4"], ["rent", "Rent an apartment for 2, $1,200 a month"], ["move", "Move to a new flat"], ["repair", "Renovate my kitchen, $8,000"], ["budget", "Plan my monthly budget of $3,000"], ["debt", "Pay off my $5,000 debt in 12 months"], ["health", "Prepare for a yearly health check"], ["baby", "Get ready for a baby with $1,500"], ["buy", "Buy a laptop under $700"]],
  [["shop", "Open a small coffee shop with $10,000"], ["social", "A month of Instagram posts for a flower shop"], ["website", "Make a website for a coffee shop"], ["sell", "Sell my old furniture"]],
  [["cv", "Find a job as an office assistant"], ["letter", "Write an email to say no to a customer"], ["quotes", "Compare 3 quotes"], ["hire", "Hire a shop assistant"], ["event", "Plan a team building day for 15 people, $800"]],
  [["party", "Plan a birthday for 20 people with $300"], ["trip", "A trip to Rome for 2, 4 days, $900"], ["tet", "Tet gifts for 10 people, $300"]],
];
export const examples = (lang: Lang) => (lang === "vi" ? VI : EN);
