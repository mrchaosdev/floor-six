import type { Lang } from "@/team/jobs";

type Words = { title: string; intro: string; what: string; where: string; who: string; rows: [what: string, where: string, who: string][]; wipe: string; wipeWhat: string; sure: string; yes: string; no: string; wiped: string; failed: string };
const EN: Words = {
  title: "Where your things go", intro: "No account, no cookies, no counting of visitors. This is everything there is.",
  what: "What", where: "Where it stays", who: "Who gets to see it",
  rows: [
    ["Jobs, plans, teams and lessons", "In this browser only, until you delete them.", "Whoever uses this browser."],
    ["What you ask in the free version", "In this browser. The answers were prepared beforehand, so nothing is sent.", "Nobody."],
    ["What you ask with real AI", "It goes through the program on your own computer to the maker you chose.", "That maker. Its own rules say how long it keeps it."],
    ["Your API key", "In the memory of this page only. Reload the page and it is gone, unless you wrote it into a file of the project yourself.", "The maker it belongs to, with each request."],
    ["Files you let the team read", "They are read in this browser. Only the text you see goes along with a job.", "Nobody in the free version. With real AI, the maker."],
    ["What you say into the microphone", "Your browser turns it into words, and nobody keeps the sound here.", "The maker of your browser: Chrome and Edge use the servers of Google and Microsoft."],
    ["A link to a plan or a result", "Everything is inside the link itself. Nothing is uploaded.", "Whoever has the link."],
    ["The visit itself", "The page lies on GitHub, which notes the address you come from, like every website.", "GitHub."],
  ],
  wipe: "Delete everything in this browser", wipeWhat: "Jobs, plans, teams, lessons and settings, of the office and of 3AM. Files you downloaded stay.", sure: "This cannot be undone. Delete it all?", yes: "Yes, delete it", no: "Keep it", wiped: "Deleted. The page starts again as new.", failed: "The browser did not allow it. Delete the data of this site in the settings of your browser.",
};
const VI: Words = {
  title: "Đồ của bạn đi đâu", intro: "Không cần tài khoản, không cookie, không đếm người xem. Tất cả chỉ có vậy:",
  what: "Cái gì", where: "Nằm ở đâu", who: "Ai thấy",
  rows: [
    ["Việc, kế hoạch, đội, bài đã học", "Chỉ trong trình duyệt này, tới khi bạn xóa.", "Người dùng chung trình duyệt này."],
    ["Điều bạn hỏi ở bản miễn phí", "Trong trình duyệt này. Câu trả lời soạn sẵn nên không gửi gì đi.", "Không ai."],
    ["Điều bạn hỏi khi dùng AI thật", "Đi qua chương trình trên máy bạn, tới hãng bạn chọn.", "Hãng đó. Họ giữ bao lâu là theo quy định của họ."],
    ["API key", "Chỉ trong bộ nhớ của trang này. Tải lại trang là mất, trừ khi bạn tự ghi key vào file của dự án.", "Hãng của key đó, mỗi lần gửi yêu cầu."],
    ["File bạn đưa cho đội đọc", "Đọc ngay trong trình duyệt. Chỉ phần chữ bạn thấy mới đi theo việc.", "Bản miễn phí thì không ai. Dùng AI thật thì hãng AI."],
    ["Lời bạn nói vào micro", "Trình duyệt đổi thành chữ, ở đây không giữ lại tiếng.", "Hãng làm trình duyệt: Chrome và Edge dùng máy chủ của Google và Microsoft."],
    ["Link kế hoạch hoặc kết quả", "Mọi thứ nằm trong chính link đó, không tải lên đâu.", "Ai có link."],
    ["Lượt vào trang", "Trang nằm trên GitHub, nơi này ghi địa chỉ mạng của bạn như mọi trang web khác.", "GitHub."],
  ],
  wipe: "Xóa hết trong trình duyệt này", wipeWhat: "Việc, kế hoạch, đội, bài học và cài đặt, của cả Văn phòng lẫn 3AM. File bạn đã tải về vẫn còn.", sure: "Xóa rồi không lấy lại được. Xóa hết nhé?", yes: "Ừ, xóa hết", no: "Giữ lại", wiped: "Đã xóa. Trang đang mở lại như mới.", failed: "Trình duyệt không cho xóa. Bạn xóa dữ liệu của trang này trong cài đặt trình duyệt nhé.",
};
export const tracesWords = (lang: Lang) => (lang === "vi" ? VI : EN);
