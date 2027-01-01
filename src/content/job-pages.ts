import type { Lang } from "../team/jobs";
import type { LibraryKind } from "../team/library/match";
import { JOBS, type JobPlace } from "./job-addresses";

/** What each job page is called and what it is good for. No promise here that the prepared answer does not keep. */
type About = [title: string, about: string];
const VI: Record<LibraryKind, About> = {
  study: ["Lập kế hoạch ôn thi", "Biết mỗi tuần có bao nhiêu giờ, giờ nào học phần nào, rồi có lịch từng tuần và cách học cho một buổi."],
  read: ["Kế hoạch đọc sách cả năm", "Chọn sách, tính mỗi ngày đọc mấy trang là kịp, kèm bảng theo dõi và mẫu ghi lại sau mỗi cuốn."],
  report: ["Chuẩn bị bài thuyết trình", "Ý chính, ba lý do, dàn bài chia theo phút, lời mở, lời kết và những câu hay bị hỏi."],
  school: ["Tổ chức họp phụ huynh", "Danh sách ký tên, chương trình theo giờ, thư mời và những việc cần làm trước, sau buổi họp."],
  menu: ["Lên thực đơn cả tuần", "Bữa tối cho 7 ngày, danh sách đi chợ tính theo số người trong nhà, và tiền chợ cả tuần."],
  rent: ["Đi thuê nhà, thuê phòng", "Tiền cần có lúc dọn vào, những thứ phải xem tận nơi, và những điều hỏi cho rõ trước khi đặt cọc."],
  move: ["Lên kế hoạch chuyển nhà", "Đồ nào mang, đồ nào bỏ, mốc thời gian, tin nhắn báo chuyển nhà và bảng so giá ba bên chuyển đồ."],
  repair: ["Lên kế hoạch sửa nhà", "Chỗ nào cần sửa, chia tiền ra sao, làm gì trước, gì sau, hỏi thợ thế nào và trả tiền theo đợt."],
  budget: ["Chia tiền lương trong tháng", "Tháng trước tiêu vào đâu, tháng này chia thế nào, kèm sổ ghi theo tuần để theo được tới cuối tháng."],
  debt: ["Lập kế hoạch trả nợ", "Ghi hết các khoản đang nợ, chọn khoản trả trước, tính bao lâu thì xong và cách nói chuyện với nơi cho vay."],
  health: ["Chuẩn bị đi khám sức khỏe", "Gọi hỏi nơi khám những gì, tờ giấy mang theo cho bác sĩ, việc trước và sau buổi khám, câu nên hỏi."],
  buy: ["Chọn mua laptop", "Ghi ra mình cần gì, chấm điểm từng máy, tính hết các khoản phải chi, và biết hỏi gì, thử gì tại chỗ."],
  shop: ["Mở quán cà phê nhỏ", "Tiền cần để mở, bán bao nhiêu thì hòa vốn, giấy tờ phải hỏi, bảng khai trương và việc của bốn tuần trước ngày mở."],
  social: ["Lên lịch đăng bài cho cửa hàng", "Khách hay hỏi gì, mỗi loại bao nhiêu bài, lịch đăng theo ngày và bốn bài viết sẵn để sửa."],
  website: ["Làm website cho cửa hàng", "Những thứ phải gom trước, chữ trên trang, một trang chủ bản thử bấm được, và cách thử trước khi mở."],
  sell: ["Bán đồ cũ trong nhà", "Chọn món nào bán, bán giá nào, tin đăng viết sẵn và câu trả lời cho người mua hay trả giá."],
  cv: ["Chuẩn bị hồ sơ xin việc", "So tin tuyển với những gì bạn có, khung CV một trang, email gửi kèm và phần chuẩn bị phỏng vấn."],
  letter: ["Viết một email khó", "Ghi lại chuyện đã xảy ra, một email giữ được lịch sự, bản ngắn để nhắn tin, và nên đáp sao khi họ trả lời."],
  quotes: ["So sánh báo giá", "Ghi rõ cần làm những gì, đặt các báo giá cạnh nhau theo từng khoản, và những điều nằm ngoài giá tiền."],
  hire: ["Tuyển nhân viên cho cửa hàng", "Cần người làm gì, tin tuyển viết sẵn, câu hỏi phỏng vấn và bảng chấm để so các ứng viên."],
  event: ["Tổ chức team building", "Danh sách và liên hệ, chia nhóm, tính suất ăn, chương trình trong ngày, thư mời và cách chia tiền."],
  party: ["Tổ chức tiệc sinh nhật", "Danh sách khách, mua bao nhiêu là đủ, thiệp mời, việc theo giờ và cách chia tiền."],
  trip: ["Lên lịch đi du lịch", "Những thứ phải tra trước khi đặt, lịch từng ngày, tiền cho cả chuyến và đồ mang theo."],
  tet: ["Chọn mua quà Tết", "Tặng những ai, mỗi người bao nhiêu tiền, gợi ý quà, và lịch mua, lịch tặng để không bị dồn."],
  baby: ["Chuẩn bị đón em bé", "Hỏi nơi sinh những gì, giỏ đồ cho mẹ và bé, chia tiền và việc cần làm theo từng mốc trước, sau ngày sinh."],
};
const EN: Record<LibraryKind, About> = {
  study: ["Make a study plan", "How many hours you really have, where they go, a plan for every week and a pattern for one session."],
  read: ["Make a reading plan for the year", "Choose the books, count the pages for each day, and keep a tracker and a note for every book."],
  report: ["Prepare a presentation", "One main point, three reasons, an outline by the minute, first and last words, and the questions you may get."],
  school: ["Plan a parents’ meeting", "A sign-in sheet, an agenda by the clock, the invitation, and what to do before and after."],
  menu: ["Plan a week of meals", "Dinner for 7 days, a shopping list worked out for the people at your table, and the food money for the week."],
  rent: ["Rent a flat or a room", "The money you need to move in, what to look at on the spot, and what to ask before you pay a deposit."],
  move: ["Plan a move", "What comes along and what goes, a countdown, the messages to send, and a sheet to compare three movers."],
  repair: ["Plan a home renovation", "What needs work, how to divide the money, what comes first, what to ask the builder and how to pay in steps."],
  budget: ["Plan your monthly budget", "What last month cost, how to divide this one, and a weekly sheet that helps you stick to it."],
  debt: ["Plan how to pay off debt", "List what you owe, decide which to pay first, see how long it takes and prepare the talk with the lender."],
  health: ["Get ready for a health check", "What to ask the clinic, a sheet for the doctor, what to do before and after, and the questions worth asking."],
  buy: ["Choose a laptop", "What you need it for, a score sheet, what it really costs, and what to ask and test before you pay."],
  shop: ["Open a small coffee shop", "The money to open, how much you have to sell, permits to ask about, a poster and the four weeks before opening."],
  social: ["Plan posts for your shop", "What customers ask, how many posts of each kind, a calendar and four captions to change as you like."],
  website: ["Make a website for a shop", "What to collect first, the words for the page, a home page you can press, and what to test before you launch."],
  sell: ["Sell things you no longer need", "What to sell, what to ask for it, an ad to post and answers for buyers who bargain."],
  cv: ["Get ready to apply for a job", "What they want next to what you have, a one-page CV, the email to go with it and the interview."],
  letter: ["Write a difficult email", "What happened, an email that stays polite, a short version to send as a message, and what to say if they answer."],
  quotes: ["Compare quotes", "Write down what exactly you need, put the offers side by side, and look at what the price does not say."],
  hire: ["Hire someone for your shop", "What the job is, a post to publish, questions for the interview and a sheet to compare people fairly."],
  event: ["Plan a team building day", "Names and contacts, groups and head count, the programme, the invitation and where the money goes."],
  party: ["Plan a birthday party", "The guest list, how much to buy, an invitation, who does what and when, and where the money goes."],
  trip: ["Plan a trip", "What to look up before you book, a plan for every day, what it costs and a packing list."],
  tet: ["Choose gifts for Tet", "Who gets a gift, how much for each, ideas, and when to buy and give so it does not all come at once."],
  baby: ["Get ready for a baby", "What to ask the hospital, the bag for mother and baby, where the money goes, and what to do when, before and after."],
};
const ALL: Record<Lang, About> = {
  vi: [`${JOBS} việc có sẵn`, "Chọn một việc, đổi số người, số tiền theo ý bạn, rồi xem cả đội chia nhau làm. Miễn phí, không cần key."],
  en: [`${JOBS} jobs that are ready`, "Pick one, change the number of people or the money, and watch the team split it. Free, no key needed."],
};
export function aboutJob({ kind, lang }: JobPlace) {
  const [title, about] = kind ? (lang === "vi" ? VI : EN)[kind] : ALL[lang];
  return { title, about, tab: `${title} | Floor Six` };
}

type Words = { all: string; yours: string; run: string; instead: string; busy: string; other: string; parts: (count: number) => string; partsWhy: string; done: string; starts: string; waits: (who: string) => string; sample: string; todo: string; more: string };
const WORDS: Record<Lang, Words> = {
  vi: { all: `Xem cả ${JOBS} việc`, yours: "Đổi câu này theo ý bạn", run: "Cho cả đội làm", instead: "Bỏ việc kia, làm việc này", busy: "Cả đội đang làm một việc khác cho bạn. Bấm nút này là việc đó dừng lại.", other: "Câu này giống một việc khác. Cả đội vẫn nhận, nhưng sẽ chia khác với các phần ở dưới.",
    parts: (count) => `Cả đội chia thành ${count} phần`, partsWhy: "Đổi số trong câu trên thì các phần này tính lại ngay.", done: "Đạt khi", starts: "Làm được ngay", waits: (who) => `Chờ ${who}`, sample: "Xem trước một tờ", todo: "Phần chỉ bạn làm được", more: "Việc gần giống" },
  en: { all: `See all ${JOBS} jobs`, yours: "Change this as you like", run: "Let the team do it", instead: "Drop that job, do this one", busy: "The team is on another job for you. This button stops it.", other: "This sounds like another job. The team will take it, but split it differently from the parts below.",
    parts: (count) => `The team splits it into ${count} parts`, partsWhy: "Change a number in the line above and these parts are worked out again.", done: "Done when", starts: "Can start now", waits: (who) => `Waits for ${who}`, sample: "A look at one sheet", todo: "What only you can do", more: "Jobs like this" },
};
export const jobWords = (lang: Lang) => WORDS[lang];
