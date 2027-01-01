import type { Workspace } from "../workspace";
import { JOBS } from "../job-addresses";

export const workspace: Workspace = {
  how: ["Nói bạn cần gì, gõ sao cũng được. Hoặc bấm một việc mẫu.", "{lead} cho xem ai làm phần nào. Bạn chưa đồng ý thì chưa ai bắt đầu.", "Từng phần được kiểm tra rồi gộp lại. Bạn sửa, in hoặc mang về dùng."],
  section: "Chỗ làm việc", title: "Một việc, sáu người giúp", intro: "Bạn nói cần gì. {lead} chia việc, cả đội cùng làm, bạn nhận một kết quả.", go: "Vào làm việc",
  question: "Bạn muốn cả đội làm gì?", give: "Giao việc", type: "Gõ theo cách của bạn", orTry: "Hoặc chọn thử một việc", allJobs: `Xem cả ${JOBS} việc`, who: "Bạn là ai?", roles: ["Người đi học", "Người bán hàng", "Dân văn phòng", "Giáo viên", "Lập trình viên", "Lo việc nhà"], code: "Vào bàn 3AM", teach: "Soạn bài cho lớp", groups: ["Học", "Nhà cửa", "Bán hàng", "Văn phòng", "Đi chơi, lễ tết"], ideas: ["Tổ chức sinh nhật cho 20 người, 5 triệu", "Đi Đà Lạt 3 ngày, 2 người, 4 triệu", "Chia lương 12 triệu cho cả tháng", "Ôn thi IELTS trong 2 tháng", "Xin việc nhân viên văn phòng", "Mua laptop dưới 15 triệu", "Lịch đăng Facebook cho tiệm hoa"], ideaKinds: ["party", "trip", "budget", "study", "cv", "buy", "social"], demoFree: "Đây là bản chạy thử miễn phí, không cần key.", liveCosts: "AI thật đang bật. Mỗi việc đều tốn tiền của bạn.", live: "AI thật", script: "Chạy thử", connect: "Nối API của bạn",
  asks: (who) => `${who} hỏi bạn`, reply: (who) => `Trả lời ${who}`, send: "Gửi",
  open: "Việc này đang làm dở", openDone: (done, all) => `Đã xong ${done}/${all} phần`, past: "Việc đã làm", openAsked: "Đang chờ bạn duyệt", openReal: "Việc này dùng AI thật. Bạn nối lại API rồi làm tiếp nhé.", onward: "Làm tiếp", drop: "Bỏ",
  playing: "Đang tự chạy ví dụ. Bấm vào đây để tự giao việc.",
  steps: ["Giao việc", "Bạn duyệt", "Nhận kết quả"], now: [
    "{lead} cắt việc thành các phần không chồng nhau. Mỗi phần có một người làm và một tiêu chí để người khác kiểm tra được.",
    "Xem cách chia trước khi ai bắt đầu. Sửa kế hoạch lúc này rất rẻ, sửa cả loạt file đã xong thì không.",
    "Những phần không cần nhau thì làm cùng lúc. Cả đội làm nhanh là nhờ chỗ này.",
    "{review} không làm ra phần đó nên đọc bằng mắt mới. Sai thì trả về đúng người đã làm.",
    "{lead} chỉ nhận các file đã xong, không nhận chuyện bàn qua lại, rồi gộp thành một kết quả.",
    "Đọc danh sách những chỗ cần tự xem lại. Cả đội làm nháp, bạn là người quyết định.",
  ], stop: "Bỏ việc này", full: "Phóng to toàn màn hình", leave: "Thu nhỏ lại",
  approve: (who, parts) => `${who} chia việc thành ${parts} phần. Bạn thấy ổn không?`, ok: "Ổn, làm đi", orChange: "Muốn sửa gì thì gõ vào đây", change: "Muốn đổi gì?",
  working: "đang làm", queued: (who) => `chờ ${who} kiểm tra`, waitsFor: (who) => `chờ ${who} làm xong`, checking: (who) => `${who} đang kiểm tra`, fixing: "phải sửa lại", done: "xong",
  free: "đang rảnh", off: "nghỉ", standby: "sẵn sàng", notYet: "chưa bắt đầu", splitting: "đang chia việc", yourYes: "chờ bạn duyệt", teamWait: "chờ cả đội", handed: "xong", stuck: "bị kẹt", stuckTitle: "Đang kẹt một chút", stuckHint: "Phần đã xong vẫn còn nguyên.", team: "Ai đang làm gì",
  ready: "Xong rồi! Đây là kết quả", another: "Giao việc khác", room: "Xem văn phòng", result: "Xem kết quả",
  details: "Xem chi tiết", hide: "Đóng chi tiết", views: "Chi tiết", chat: "Trò chuyện", chatWhy: "mọi câu đã nói", files: "File", filesWhy: "từng phần đang làm", map: "Sơ đồ", mapWhy: "ai cần file của ai", board: "Bảng việc", boardWhy: "đổi model cho từng phần", log: "Nhật ký", logWhy: "từng lệnh đã chạy", cost: "Chi phí", costWhy: "bao nhiêu tiền",
};
