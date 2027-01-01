import type { Lang } from "@/team/jobs";
import type { Kind, Own } from "@/team/staff";

type Ready = Omit<Own, "id">;
type Words = {
  add: string; intro: string; full: string; ready: string; name: string; kind: string; kinds: Record<Kind, string>; body: string; bodyHint: string; never: string; neverHint: string; figure: string; figures: (n: number) => string;
  save: string; change: string; cancel: string; drop: string; sure: string; stay: string; taken: string; people: Ready[];
};
const VI: Words = {
  add: "Thêm người", intro: "Cả đội tối đa tám người. Người giỏi là người có đúng một việc và một điều không được làm.", full: "Đủ tám người rồi. Muốn thêm người mới thì cho một người bạn đã thêm nghỉ hẳn.", ready: "Lấy người có sẵn rồi sửa",
  name: "Tên", kind: "Làm giống ai", kinds: { gather: "Tìm dữ kiện", analyse: "Phân tích", make: "Làm ra" }, body: "Việc của người này", bodyHint: "Dịch sang tiếng Anh, giữ nguyên con số", never: "Điều không được làm", neverHint: "Không đổi tên riêng", figure: "Hình người", figures: (n) => `Hình ${n}`,
  save: "Nhận vào đội", change: "Sửa việc", cancel: "Thôi", drop: "Cho nghỉ hẳn", sure: "Nghỉ hẳn", stay: "Giữ lại", taken: "Có người tên này rồi.",
  people: [
    { name: "Mít", kind: "make", body: "Dịch phần được giao sang tiếng Anh, câu ngắn, giữ nguyên con số.", never: "Không đổi tên riêng và số tiền", row: 12 },
    { name: "Na", kind: "analyse", body: "Đóng vai khách khó tính và ghi ra những chỗ khách sẽ hỏi lại.", never: "Không khen cho có", row: 0 },
    { name: "Bưởi", kind: "gather", body: "Gom mọi khoản phải chi vào một bảng, ghi rõ khoản nào còn thiếu giá.", never: "Không tự đoán giá", row: 9 },
  ],
};
const EN: Words = {
  add: "Add somebody", intro: "There is room for eight. Good team members have one job and one thing they must not do.", full: "All eight desks are taken. To add somebody else, let one of those you added go.", ready: "Start from somebody ready made",
  name: "Name", kind: "Works like", kinds: { gather: "Gathers", analyse: "Analyses", make: "Makes" }, body: "Their job", bodyHint: "Translate into Spanish and keep every number", never: "What they must not do", neverHint: "Never changes a name", figure: "Figure", figures: (n) => `Figure ${n}`,
  save: "Add to the team", change: "Change the job", cancel: "Cancel", drop: "Let go", sure: "Let go", stay: "Keep", taken: "Somebody has that name already.",
  people: [
    { name: "Mia", kind: "make", body: "Translates their part into Spanish, in short sentences, and keeps every number.", never: "Never changes a name or an amount", row: 12 },
    { name: "Rex", kind: "analyse", body: "Plays the difficult customer and lists what a customer would ask about.", never: "Never praises to be nice", row: 0 },
    { name: "Ben", kind: "gather", body: "Puts every cost into one table and marks where a price is missing.", never: "Never guesses a price", row: 9 },
  ],
};
export const newcomer = (lang: Lang) => (lang === "vi" ? VI : EN);
