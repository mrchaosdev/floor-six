import type { Look } from "../looks";

/** What the Vietnamese looks say in the same words. */
export const COMMON = {
  chat: "chat với", scripted: "diễn thử", live: "AI thật", script: "diễn thử", connect: "nối API", download: "Tải kết quả về", try: "Việc sai thử", all: "tất cả", papers: "File", checkGoal: "Số, ngày, tên đều khớp nguồn",
  mergeGoal: "Đủ các phần, không sót", assumed: "Tự giả định", every: "từng phần", reading: "Đang đọc", notStarted: "Chưa bắt đầu", waitsFor: "Chờ", review: "Bạn tự xem lại", open: "Mở", close: "Đóng",
  together: ["Chạy song song, nhiều nhất", "Tổng thời gian chờ nhau", "Số lần sửa lại"], rename: "Đổi tên", model: "Model", price: (read, write) => `$${read} đọc, $${write} viết mỗi triệu token`, justRun: "Chạy luôn",
  apiTitle: "Nối API của bạn", keyHint: "Chỉ nằm trong tab này và gửi tới máy chủ của bạn. Tải lại trang là mất.", connectIt: "Nối", forget: "Ngắt",
  noServer: "Trang này không có máy chủ phía sau. Tải dự án về, chạy npm run dev rồi nối key ở đó.", dataTitle: "Dữ liệu của bạn", name: "Tên", url: "Địa chỉ", about: "Trong đó có gì", aboutHint: "Đơn hàng 30 ngày qua",
  header: "Header, nếu cần", secret: "Giá trị", add: "Thử rồi thêm", testing: "Đang hỏi", answers: "Nó trả lời:", remove: "Bỏ", notLocal: "Trên trang công khai thì thêm dữ liệu trong server.ts. Ô này chỉ chạy trên máy của bạn.",
} satisfies Partial<Look["ui"]>;
