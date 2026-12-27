import type { Look } from "./looks";
import { lesson } from "./lesson";
import { named } from "../team/staff";

/** What the work section says. Written for someone who has never heard of agents, so no trade words until the details are opened. */
type Workspace = {
  /** What happens at each step, for the first visit. */
  how: [string, string, string];
  section: string; title: string; intro: string; go: string;
  question: string; give: string; type: string; orTry: string; ideas: string[]; demoFree: string; liveCosts: string; live: string; script: string; connect: string;
  asks: (who: string) => string; reply: (who: string) => string; send: string;
  playing: string;
  open: string; openDone: (done: number, all: number) => string; openAsked: string; openReal: string; onward: string; drop: string;
  steps: [string, string, string]; now: string[]; stop: string; full: string; leave: string;
  approve: (who: string, parts: number) => string; ok: string; orChange: string; change: string;
  working: string; queued: (who: string) => string; waitsFor: (who: string) => string; checking: (who: string) => string; fixing: string; done: string;
  free: string; off: string; standby: string; notYet: string; splitting: string; yourYes: string; teamWait: string; handed: string; stuck: string; stuckTitle: string; stuckHint: string; team: string;
  ready: string; another: string; room: string; result: string;
  details: string; hide: string; views: string; chat: string; chatWhy: string; files: string; filesWhy: string; map: string; mapWhy: string; board: string; boardWhy: string; log: string; logWhy: string; cost: string; costWhy: string;
};

const EN: Workspace = {
  how: ["Say what you need in your own words, or press an example.", "{lead} shows who does what. Nothing starts before you say yes.", "The parts are checked and put together. Print it, change it or take it along."],
  section: "Work", title: "One job, six helpers", intro: "Say what you need. {lead} splits the work, the team does it, and you get one result.", go: "Start working",
  question: "What should the team do?", give: "Give the job", type: "Type it in your own words", orTry: "Or try one of these", ideas: ["Plan a birthday for 20 people with $300", "A trip to Rome for 2, 4 days, $900", "Find a job as an office assistant", "Buy a laptop under $700", "Study for a driving test in 3 weeks"], demoFree: "This is a free demo. No key needed.", liveCosts: "Real AI is on. Every job costs you money.", live: "Real AI", script: "Free demo", connect: "Connect your API",
  asks: (who) => `${who} asks you`, reply: (who) => `Answer ${who}`, send: "Send",
  open: "You left this unfinished", openDone: (done, all) => `${done} of ${all} parts are done`, openAsked: "Waiting for your approval", openReal: "It uses real AI. Connect your API again to go on.", onward: "Continue", drop: "Drop it",
  playing: "Playing an example by itself. Press here to give your own job.",
  steps: ["Give the job", "You approve", "Get the result"], now: [], stop: "Cancel job", full: "Fill the screen", leave: "Leave full screen",
  approve: (who, parts) => `${who} split the job into ${parts === 1 ? "1 part" : `${parts} parts`}. Does that look right?`, ok: "Looks good, start", orChange: "Want it different? Type it here", change: "Want to change something?",
  working: "working", queued: (who) => `waiting for ${who} to check`, waitsFor: (who) => `waiting for ${who}`, checking: (who) => `${who} is checking`, fixing: "fixing it", done: "done",
  free: "free", off: "day off", standby: "ready", notYet: "not started", splitting: "splitting the job", yourYes: "waiting for you", teamWait: "waiting for the team", handed: "done", stuck: "stuck", stuckTitle: "Stuck for a moment", stuckHint: "Finished parts are kept.", team: "Who is doing what",
  ready: "Done! Here is your result", another: "Give another job", room: "See the office", result: "See the result",
  details: "Show details", hide: "Hide details", views: "Details", chat: "Chat", chatWhy: "everything that was said", files: "Files", filesWhy: "each part as it is made", map: "Map", mapWhy: "who needs whose file", board: "Task board", boardWhy: "change the model for each part", log: "Log", logWhy: "every command that ran", cost: "Cost", costWhy: "how much money",
};

const VI: Workspace = {
  how: ["Nói bạn cần gì, gõ sao cũng được. Hoặc bấm một việc mẫu.", "{lead} cho xem ai làm phần nào. Bạn chưa đồng ý thì chưa ai bắt đầu.", "Từng phần được kiểm tra rồi gộp lại. Bạn sửa, in hoặc mang về dùng."],
  section: "Chỗ làm việc", title: "Một việc, sáu người giúp", intro: "Bạn nói cần gì. {lead} chia việc, cả đội cùng làm, bạn nhận một kết quả.", go: "Vào làm việc",
  question: "Bạn muốn cả đội làm gì?", give: "Giao việc", type: "Gõ theo cách của bạn", orTry: "Hoặc chọn thử một việc", ideas: ["Tổ chức sinh nhật cho 20 người, 5 triệu", "Đi Đà Lạt 3 ngày, 2 người, 4 triệu", "Chia lương 12 triệu cho cả tháng", "Ôn thi IELTS trong 2 tháng", "Xin việc nhân viên văn phòng", "Mua laptop dưới 15 triệu", "Lịch đăng Facebook cho tiệm hoa"], demoFree: "Đây là bản chạy thử miễn phí, không cần key.", liveCosts: "AI thật đang bật. Mỗi việc đều tốn tiền của bạn.", live: "AI thật", script: "Chạy thử", connect: "Nối API của bạn",
  asks: (who) => `${who} hỏi bạn`, reply: (who) => `Trả lời ${who}`, send: "Gửi",
  open: "Việc này đang làm dở", openDone: (done, all) => `Đã xong ${done}/${all} phần`, openAsked: "Đang chờ bạn duyệt", openReal: "Việc này dùng AI thật. Bạn nối lại API rồi làm tiếp nhé.", onward: "Làm tiếp", drop: "Bỏ",
  playing: "Đang tự chạy ví dụ. Bấm vào đây để tự giao việc.",
  steps: ["Giao việc", "Bạn duyệt", "Nhận kết quả"], now: ["", "", "Những phần không cần nhau thì làm cùng lúc. Cả đội làm nhanh là nhờ chỗ này."], stop: "Bỏ việc này", full: "Phóng to toàn màn hình", leave: "Thu nhỏ lại",
  approve: (who, parts) => `${who} chia việc thành ${parts} phần. Bạn thấy ổn không?`, ok: "Ổn, làm đi", orChange: "Muốn sửa gì thì gõ vào đây", change: "Muốn đổi gì?",
  working: "đang làm", queued: (who) => `chờ ${who} kiểm tra`, waitsFor: (who) => `chờ ${who} làm xong`, checking: (who) => `${who} đang kiểm tra`, fixing: "phải sửa lại", done: "xong",
  free: "đang rảnh", off: "nghỉ", standby: "sẵn sàng", notYet: "chưa bắt đầu", splitting: "đang chia việc", yourYes: "chờ bạn duyệt", teamWait: "chờ cả đội", handed: "xong", stuck: "bị kẹt", stuckTitle: "Đang kẹt một chút", stuckHint: "Phần đã xong vẫn còn nguyên.", team: "Ai đang làm gì",
  ready: "Xong rồi! Đây là kết quả", another: "Giao việc khác", room: "Xem văn phòng", result: "Xem kết quả",
  details: "Xem chi tiết", hide: "Đóng chi tiết", views: "Chi tiết", chat: "Trò chuyện", chatWhy: "mọi câu đã nói", files: "File", filesWhy: "từng phần đang làm", map: "Sơ đồ", mapWhy: "ai cần file của ai", board: "Bảng việc", boardWhy: "đổi model cho từng phần", log: "Nhật ký", logWhy: "từng lệnh đã chạy", cost: "Chi phí", costWhy: "bao nhiêu tiền",
};

/** The yard and the night talk to you their own way. Their title and first lines stay their own jokes, from looks.ts. */
const FARM: Workspace = {
  ...VI, how: ["Ông phán một câu, hoặc bấm một việc bên cạnh.", "{lead} trình ai làm phần nào. Ông chưa gật thì chưa đứa nào dám làm.", "{review} soi xong mới dâng lên. Ông sửa, in hay cất đi đều được."], ideas: ["Tiệc tân gia cho 30 người, 10 triệu", "Đi Huế 4 ngày, 3 người, 9 triệu", "Mua điện thoại dưới 8 triệu", "Chuyển nhà cuối tháng này"], section: "Sân nhà", go: "Ra sân sai việc", question: "Ông muốn sai việc gì ạ?", give: "Sai việc", ok: "Gật đầu", orChange: "Muốn sửa gì ông cứ phán vào đây", change: "Ông đổi ý ạ?",
  approve: (who, parts) => `${who} chia thành ${parts} mâm việc. Ông gật chứ ạ?`, yourYes: "chờ ông gật", teamWait: "chờ chúng nó", off: "về quê", ready: "Mâm đã dọn xong, mời ông xơi", another: "Sai việc khác", room: "Xem cái sân",
};
const NIGHT: Workspace = {
  ...VI, how: ["Gõ một câu như nhắn đồng nghiệp, hoặc bấm một task mẫu.", "{lead} chia task cho sếp xem. Chưa duyệt thì chưa ai chạy.", "Review xong mới merge. Sếp sửa, in hoặc mang đi dùng."], ideas: ["Làm website cho quán cà phê", "Xin việc lập trình viên", "Mua laptop dưới 25 triệu", "Team building cho 15 người"], section: "Ngoài ruộng", go: "Ra ruộng", question: "Đêm nay ship gì, sếp?", give: "Giao task", ok: "Duyệt, chạy đi", orChange: "Muốn sửa gì sếp gõ vào đây", change: "Sếp đổi ý?",
  approve: (who, parts) => `${who} chia thành ${parts} task. Sếp duyệt không?`, yourYes: "chờ sếp duyệt", off: "đang ngủ", ready: "Xong rồi sếp! Đây là bản merge", another: "Giao task khác", room: "Ra xem ruộng",
};

export const workspace = (look: Look): Workspace => {
  const { id, lang } = look;
  const own = id === "farm" ? FARM : id === "night" ? NIGHT : lang === "vi" ? VI : EN;
  const words = named(id === "office" ? own : { ...own, title: look.ui.title, intro: look.ui.intro });
  // The six explanations are the lesson’s, except the one that needs a plainer word here.
  return { ...words, now: lesson(lang).steps.map(([, why], i) => words.now[i] || why) };
};
