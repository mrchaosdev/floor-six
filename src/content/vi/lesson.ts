import type { Lesson } from "../lesson";

export const lesson: Lesson = {
  guide: "Chuyện gì đang diễn ra", idle: "Giao cho {lead} một việc. Mỗi bước sẽ được giải thích ở đây ngay lúc nó diễn ra.",
  pause: "Tạm dừng", go: "Chạy tiếp",
  flow: "Sơ đồ", splits: "Chia việc", checks: "Kiểm tra từng phần", nobody: "Không ai kiểm tra", result: "Kết quả", gets: "Nhận được", blind: "Không thấy", gives: "Giao lại", why: "Vì sao",
  request: "Yêu cầu của bạn", slip: "Phiếu việc", goal: "Xong khi", yourChat: "Đoạn chat của bạn với {lead}", others: "Phần của người khác:", copy: "Chép kế hoạch này thành prompt", copied: "Đã chép. Dán vào chat AI nào cũng dùng được.", copyFailed: "Trình duyệt không cho chép.", follow: "Xem theo tiến độ", tap: "Bấm vào ai cũng được để xem người đó biết gì.",
  lead: { gets: ["Yêu cầu của bạn", "Các file đã xong, vào lúc cuối"], blind: ["Từng phần được làm ra thế nào"], gives: ["Mỗi phần một phiếu việc", "Một kết quả chung"], why: "Một agent nắm toàn bộ công việc, nên những agent khác chỉ cần biết phần của mình." },
  review: { gets: ["Tiêu chí của phần đó", "File đã xong", "Nguồn dùng để làm ra nó"], blind: ["Ai làm và làm thế nào"], gives: ["Đồng ý, hoặc lỗi nặng nhất"], why: "Người làm ra thường tin là mình đúng. Người kiểm tra riêng thì không có gì để bênh." },
  final: { gets: ["Mọi file đã xong", "Những lỗi chưa ai sửa được"], blind: ["Từng phần được làm ra thế nào"], gives: ["Một kết quả và danh sách cho bạn xem lại"], why: "Cả bản được đọc lại một lần nữa, vì từng phần đúng mà ghép vào vẫn có thể lệch nhau." },
  side: "Phần này không cần file của ai nên bắt đầu được ngay.", waits: (files) => `Phần này dựa trên ${files}. Làm sớm hơn thì chỉ có đoán.`,
  bold: "Chạy lại mà không có {review}", unchecked: "Lần này không ai kiểm tra. Mở các file ra và tìm lỗi đã lọt qua.", again: "Gọi {review} về rồi chạy lại",
  own: {
    title: "Giờ bạn làm trưởng nhóm", intro: "Kế hoạch này có vài lỗi. Sửa lại hoặc viết kế hoạch của bạn, rồi cho cả đội chạy thử xem sao.", ask: "Khi xong việc bạn muốn có gì?", name: "Tên phần việc", goal: "Xong khi", goalHint: "Đủ 20 tên, tên nào cũng có địa chỉ", who: "Ai làm", type: "Làm ra", waits: "Phải chờ", add: "Thêm một phần", full: "Năm phần là đủ. Càng nhiều phần thì gộp lại càng mất công.", remove: "Xóa phần", open: "Sửa phần", coach: "Trước khi chạy", fine: "Các phần rõ ràng, tiêu chí kiểm tra được, không ai chờ thừa. Chạy được rồi.", one: "Một agent", team: "Cả đội này", steps: (n) => `${n} bước`,
    run: "Cho cả đội chạy", copy: "Chép thành prompt", skill: "Tải cho Claude Code", skillWhy: "Mỗi phần thành một agent, cả kế hoạch thành một skill", skillSaved: (name) => `Đã tải. Giải nén vào thư mục làm việc, mở Claude Code ở đó rồi gõ /${name}`, reset: "Làm lại từ ví dụ", live: "AI thật đang bật. Hãng trả phí sẽ trừ tiền của bạn; model chạy trên máy bạn thì miễn phí.", script: "Cả đội sẽ diễn đủ từng bước. Nội dung chỉ là bản mẫu cho tới khi bạn nối API.",
    kinds: { gather: "Tìm dữ kiện", analyse: "Phân tích", make: "Làm ra" }, types: { text: "Bài viết", table: "Bảng", poster: "Poster", page: "Trang web" },
    share: {
      share: "Chia sẻ kế hoạch này", copied: "Đã chép link", paste: "Dán gửi cho bạn bè. Kế hoạch nằm ngay trong link, không tải lên đâu cả.", byHand: "Trình duyệt không cho chép. Bạn lấy link ở đây:", peek: "Xem thử người nhận sẽ thấy gì", peekTitle: "Người nhận sẽ thấy thế này",
      title: "Có người gửi bạn một kế hoạch", broken: "Link này bị thiếu mất một đoạn. Hãy nhờ người gửi gửi lại.", close: "Đóng", watch: "Xem đội làm", edit: "Sửa lại", back: "Về kế hoạch của tôi",
      first: "Đầu tiên", then: "Tiếp theo", together: (n) => `${n} phần làm cùng lúc`, noGoal: "Chưa có tiêu chí", finish: "{review} kiểm tra từng phần, {lead} gộp lại thành một.", unchecked: "{lead} gộp lại thành một. Không ai kiểm tra.",
    },
    sample: { ask: "Tiệc sinh nhật cho 20 người", parts: [
      { id: "own-1", title: "Danh sách khách", goal: "Đủ 20 tên, ghi rõ ai kiêng món gì", kind: "gather", type: "table", needs: [] },
      { id: "own-2", title: "Thiệp mời", goal: "Phải đẹp", kind: "make", type: "poster", needs: ["own-1"] },
      { id: "own-3", title: "Thực đơn", goal: "", kind: "analyse", type: "table", needs: ["own-2"] },
    ] },
  },
  makers: {
    title: "Trộn nhiều hãng", intro: "Claude, GPT, Gemini, DeepSeek, GLM và model của riêng bạn làm chung một đội được. Người kiểm tra dùng model hãng khác có thể thấy lỗi mà hãng đầu bỏ qua.", all: (name) => `Toàn ${name}`, mix: "Trộn Claude, GPT, Gemini",
    noKey: "chưa có key", key: (name) => `API key của ${name}`, on: "Đã nối", off: "Chưa nối", server: "bằng key trên máy chủ",
    reads: "Mỗi agent gửi yêu cầu, tài liệu và dữ liệu của phần đó tới nơi chạy model nó dùng: hãng làm ra model, hoặc địa chỉ bạn nhập cho Hãng khác. Model chạy trên máy bạn thì dữ liệu ở lại trên máy. Một việc có thể dùng mọi hãng đã nối.",
    pick: "Bấm vào một hãng để nối.", address: "Địa chỉ", model: "Tên model", optionalKey: "Key, nếu cần", ollama: "API nào nói giống OpenAI cũng được. Ollama: http://localhost:11434/v1", fillOllama: "Điền sẵn Ollama", onlyLocal: "Địa chỉ riêng chỉ chạy khi Floor Six chạy trên máy của bạn.",
    installed: "Model có ở đó. Bấm để chọn:", connectedHere: "Nối được rồi. Việc sau là làm thật, chạy trên máy của bạn, không tốn tiền.", connectedOwn: "Nối được rồi. Việc sau là làm thật và gửi tới địa chỉ của Hãng khác.",
  },
  stuck: { label: "kẹt", title: "Đang chờ model", trying: "Đang thử lại", next: (time) => `Tự thử lại sau ${time}`, yours: "Chỗ này không tự hết được", retry: "Thử lại ngay", stop: "Dừng việc", pick: "Phần đã xong vẫn còn. Bạn cũng có thể nối thêm key, hoặc chọn model khác." },
  cost: {
    byMaker: "Theo từng hãng", sizes: ["Nhỏ", "Vừa", "Lớn"],
    tab: "Chi phí", head: ["Ai", "Model", "Chi phí", "", "Lượt gọi", "Token đọc", "Token viết"], all: "Cả việc này", steps: { plan: "Chia việc", make: "Làm lần đầu", check: "Kiểm tra", fix: "Sửa lại", merge: "Gộp lại", talk: "Tin nhắn của bạn" },
    where: "Tiền đi vào đâu", what: "Cũng số token đó, nếu chỉ dùng một model", whatNote: "Model khác sẽ viết ra số token khác, nên phần này chỉ cho thấy chênh lệch về giá.",
    empty: "Chưa tốn gì. Kế hoạch do bạn tự viết thì chưa mất tiền cho tới khi các phần bắt đầu chạy.",
    real: "Số token do từng hãng báo về, nhân với giá niêm yết của hãng đó. Token viết gồm cả phần suy nghĩ. Số cuối cùng là trên hóa đơn của bạn. DeepSeek được tính theo giá giờ cao điểm, ngoài giờ đó thực tế rẻ hơn.", demo: "Đây là ước tính. Bản diễn thử không tốn tiền. Số này tính theo độ dài văn bản và bỏ qua phần suy nghĩ, nên chạy thật sẽ tốn hơn.",
    more: "≥ nghĩa là có lượt gọi còn đang chạy, bị ngắt giữa chừng, hoặc dùng model chưa rõ giá.", noPrice: "chưa rõ giá", session: "Đã tiêu từ lúc mở trang",
  },
  enough: {
    title: "Một agent là đủ chưa?", intro: "Nhiều khi đủ rồi. Chọn một việc, hoặc tự đổi các phần, rồi xem bên nào xong trước.",
    find: "Thử tìm một việc cả đội xong trước, và một việc một agent xong trước.",
    jobs: [["Đổi tên một cái nút", [false]], ["Lên kế hoạch ra mắt", [false, true, false, false]], ["Viết truyện, từng chương một", [false, true, true, true]], ["Đọc sáu bản hợp đồng", [false, false, false, false, false, false]]],
    try: "Việc để so sánh", parts: "Số phần", workers: "Số agent làm các phần", fewer: "Bớt", more: "Thêm", part: "Phần", needs: (n) => `cần phần ${n}`, free: "làm lúc nào cũng được",
    lanes: ["Trưởng nhóm", "Agent", "Kiểm tra"], one: "Một agent, không ai kiểm tra", team: "Cả đội, có kiểm tra", steps: (n) => `${n} bước`, asks: (n) => `Một agent có thể làm trong một lần gọi model. Cả đội ở đây gọi ít nhất ${n} lần: chia việc, từng phần, từng lần kiểm tra, gộp lại và kiểm tra lần cuối. Tức là tốn tiền hơn.`,
    single: "Dùng một agent. Không có gì để chia, gọi cả đội chỉ thêm họp.", chain: "Dùng một agent. Phần nào cũng chờ phần trước nên không ai làm song song được.", faster: (saved) => `Dùng cả đội. Nhanh hơn ${saved} bước, và phần nào cũng được kiểm tra.`, slower: "Muốn nhanh thì dùng một agent. Cả đội mất cho chia việc và kiểm tra nhiều hơn phần tiết kiệm được.", idle: (n) => `${n} agent không có phần nào để làm. Bớt đi được.`,
    note: "Mô hình đơn giản: mỗi phần 4 bước, còn chia việc, mỗi lần kiểm tra và gộp lại là 1 bước. Việc thật sẽ khác.",
  },
};
