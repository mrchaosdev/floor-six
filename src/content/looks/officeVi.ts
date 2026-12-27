import type { Look } from "../looks";
import { BASE } from "./base";
import { COMMON } from "./common";

/** The office in Vietnamese. Same floor, same people. */
export const OFFICE_VI: Look = {
  ...BASE,
  name: "Văn phòng",
  lang: "vi",
  grumbles: ["Đang làm đây"],
  strike: ["Ơ...", "Nghỉ!"],
  thanks: ["Cảm ơn", "Cảm ơn"],
  hello: "Chào bạn. Hôm nay cần làm gì? Mình lên bảng việc, bạn duyệt rồi cả đội bắt đầu.",
  said: { ok: "Bắt đầu nhé?", good: "Đạt", notYet: "Chưa được", fixed: "Sửa rồi", here: "Của bạn đây", waiting: (who) => `Đang chờ ${who}`, doing: (doing) => doing, checking: "So với nguồn", merging: "Đang gộp lại", changing: "Đang sửa", waits: (files) => `chờ ${files.join(" và ")}`, takes: (file) => `tự làm ${file}, không còn ai`, up: (tier) => `được chuyển lên ${tier}`, fresh: "đọc lại từ đầu, không nhớ gì trước đó", result: "kết quả" },
  people: {
    lead: { job: "Trưởng nhóm", body: "Đọc yêu cầu, lên bảng việc, giao việc rồi gộp kết quả.", never: "Không tự duyệt việc của mình" },
    gather: { job: "Tìm dữ kiện", body: "Đọc yêu cầu và dữ liệu của bạn, ghi rõ từng dữ kiện lấy ở đâu.", never: "Không đoán chỗ còn thiếu" },
    analyse: { job: "Phân tích", body: "So sánh, tính toán và nói rõ kết quả có nghĩa gì.", never: "Không sửa dữ liệu gốc" },
    make1: { job: "Làm ra", body: "Viết, vẽ hoặc dựng một phần. Có hai người nên hai phần chạy được cùng lúc.", never: "Không đụng vào bản cuối" },
    make2: { job: "Làm ra", body: "Cùng việc như trên, ngồi bàn bên cạnh.", never: "Không viết vào file của người khác" },
    review: { job: "Kiểm tra", body: "So từng phần với nguồn, rồi so bản cuối với các phần.", never: "Không sửa hộ" },
  },
  jobs: ["Khai trương tiệm bánh vào thứ Bảy"],
  ui: { ...COMMON,
    links: [["work", "Làm việc"], ["learn", "Học thử"], ["plan", "Tự chia việc"], ["team", "Cả đội"], ["connect", "Nối API"], ["help", "Hỏi đáp"]], title: "Một câu chat, sáu agent",
    intro: "Giao việc cho {lead}, rồi xem các agent chia việc, làm cùng lúc và kiểm tra nhau ra sao.",
    room: "Văn phòng nhìn từ trên xuống. Sáu người đi lại giữa bàn làm việc, bàn họp và quầy cà phê. Đường chấm là tin nhắn họ gửi nhau.", placeholder: "Bạn cần làm gì?", busyPlaceholder: "Thử: đổi poster sang màu xanh",
    run: "Duyệt, chạy đi", idle: "$ chờ giao việc", hurry: "Đi nhanh hơn", treat: "", board: "Bảng việc", head: ["", "Việc", "Ai", "Model", "Chờ", "Xong khi"], check: "Kiểm tra từng phần", merge: "Gộp lại", last: "Kiểm tra kết quả",
    lastGoal: "Đọc bằng mắt mới, so với các phần đã duyệt", empty: "Bảng việc sẽ hiện ở đây. Bạn chưa duyệt thì chưa ai bắt đầu.",
    status: { todo: "", waiting: "chờ", doing: "đang làm", checking: "kiểm tra", fixing: "trả lại", done: "xong" }, unchecked: "Chưa ai kiểm tra:", result: "kết quả", sheetTitle: "Ai làm gì, lúc nào",
    sheetIntro: "Bảng này tự điền trong lúc cả đội làm. Đoạn kẻ sọc là agent đang chờ người khác.", kinds: { plan: "Chia việc", work: "Làm", check: "Kiểm tra", fix: "Sửa", wait: "Chờ" },
    liveNote: "AI thật đang làm việc. Đi lại trong phòng cũng mất chút thời gian.", scriptNote: "Bản diễn thử, chưa nối model AI nào. Một giây ở đây tương đương vài phút làm việc.",
    staffTitle: "Năm vai, vai nào cũng có điều không được làm", staffIntro: "Bấm vào tên để đổi. Chọn model cho từng vai, không ai dùng model lớn hơn trưởng nhóm. Cho ai nghỉ thì người khác làm thay, trừ người kiểm tra.",
    off: "Cho nghỉ hôm nay", back: "Gọi đi làm lại", neverOff: "Không nghỉ", before: "Khi bảng việc xong", askMe: "Cho mình xem trước", apiIntro: "Có key thì cả đội thôi diễn và làm thật. Thêm dữ liệu của bạn thì họ đọc luôn.",
    connected: "Nối được rồi. Việc tiếp theo là làm thật và tốn tiền của bạn.", dataIntro: "Một địa chỉ trả về JSON hoặc chữ. Trưởng nhóm chọn ai đọc. Đặt {q} vào chỗ điền từ cần tìm.", askedTitle: "Khách hay hỏi",
    asked: [
      ["Tôi có xem được từng agent đang làm gì không?", "Được hết. Hỏi trưởng nhóm tới đâu rồi, hoặc bấm Xem chi tiết, mở Nhật ký rồi chọn một tên để đọc mọi lệnh người đó đã chạy."],
      ["Có agent làm sai thì sao?", "{review} trả lại, tối đa hai lần. Lần thứ hai phần đó được dùng model lớn hơn. Vẫn sai thì ghi vào danh sách cho bạn xem, không giấu đi."],
      ["Đang làm mà đổi ý được không?", "Được. Bạn nói cần khác chỗ nào, ai làm phần đó sẽ sửa, những người khác vẫn làm tiếp."],
      ["Họ có tự ý làm gì không?", "Họ chỉ đọc, viết và làm nháp. Không gửi, xóa, đăng hay mua gì được."],
      ["Sao là sáu mà không phải sáu mươi?", "Càng nhiều người phải trao đổi với nhau thì việc càng chậm. Việc nhỏ chỉ cần một agent."],
    ],
    foot: "{lead} đang nghe", made: "Công ty này không có thật. Hình người do",
  },
};
