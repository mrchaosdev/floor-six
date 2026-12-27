import { JOBS, type Lang, type ScriptedJob } from "../team/jobs";
import { person, type Role, type Tier } from "../team/staff";
import type { Status } from "../team/director";
import { WORDS, type Words } from "./words";

/**
 * Three ways to show the same team: an office, a cornfield at three in the morning, and the yard of Phú Ông, the rich landlord from the
 * Vietnamese folk rhyme about Bờm, who turned down oxen and ponds for a ball of sticky rice.
 * In the yard you are the landlord, and the joke is on you.
 */
export type Look = {
  id: "office" | "farm" | "night"; name: string; brand: string;
  /** What they mutter when hurried, shout on strike and say when treated. The first one is the lead’s, or the checker’s. */
  grumbles: string[];
  /** How much hurrying they take before they stop. Everyone at once counts double. */
  patience: number; strike: [string, string]; thanks: [string, string];
  lang: Lang; words: Record<Lang, Words>; jobs: ScriptedJob[]; hello: string;
  /** What people say out loud. */
  said: { ok: string; good: string; notYet: string; fixed: string; here: string; waiting: (who: string) => string; doing: (doing: string) => string; checking: string; merging: string; changing: string;
    /** In the log. */
    waits: (files: string[]) => string; takes: (file: string) => string; up: (tier: string) => string; fresh: string; result: string };
  tier: Record<Tier, string>;
  people: Record<Role, { job: string; body: string; never: string }>;
  ui: {
    links: [string, string][]; hire: string; title: string; intro: string; chat: string; scripted: string; live: string; script: string; connect: string; room: string;
    placeholder: string; busyPlaceholder: string; run: string; download: string; try: string; all: string; idle: string; hurry: string; treat: string;
    board: string; papers: string; head: [string, string, string, string, string, string]; check: string; checkGoal: string; merge: string; mergeGoal: string; last: string; lastGoal: string; assumed: string; every: string;
    empty: string; status: Record<Status, string>; reading: string; notStarted: string; waitsFor: string; unchecked: string; review: string; result: string; open: string; close: string;
    sheetTitle: string; sheetIntro: string; kinds: Record<"plan" | "work" | "check" | "fix" | "wait", string>; together: [string, string, string]; liveNote: string; scriptNote: string;
    staffTitle: string; staffIntro: string; rename: string; model: string; price: (read: string, write: string) => string; off: string; back: string; neverOff: string; before: string; askMe: string; justRun: string;
    apiTitle: string; apiIntro: string; keyHint: string; connectIt: string; connected: string; forget: string; noServer: string; dataTitle: string; dataIntro: string; name: string; url: string; about: string; aboutHint: string; header: string; secret: string; add: string; testing: string; answers: string; remove: string; notLocal: string;
    askedTitle: string; asked: [string, string][]; foot: string; made: string;
  };
  colors: Record<string, string>;
};

const OFFICE: Look = {
  id: "office", name: "Office", brand: "Floor Six", grumbles: ["On it"], patience: 3, strike: ["Well...", "Break!"], thanks: ["Thanks", "Thanks"], lang: "en", words: WORDS, jobs: JOBS,
  hello: "Morning. What do you need done? I make a task board, you say yes, and the team gets going.",
  said: { ok: "OK to start?", good: "Good", notYet: "Not yet", fixed: "Fixed", here: "Here you go", waiting: (who) => `Waiting for ${who}`, doing: (doing) => doing, checking: "Comparing with the source", merging: "Putting it together", changing: "Changing it", waits: (files) => `waits for ${files.join(" and ")}`, takes: (file) => `takes ${file}, nobody else is in`, up: (tier) => `moves up to ${tier}`, fresh: "starts with a clean slate", result: "the result" },
  tier: { haiku: "haiku", sonnet: "sonnet", opus: "opus" },
  people: Object.fromEntries((["lead", "gather", "analyse", "make1", "make2", "review"] as Role[]).map((id) => [id, person(id)])) as unknown as Look["people"],
  ui: {
    links: [["floor", "The team"], ["enough", "One or a team?"], ["staff", "Roles and models"], ["api", "Your API"], ["questions", "Questions"]],
    hire: "Plan your own", title: "One chat, six agents", intro: "Tell {lead} what you need, then watch how agents split a job, share the work and check each other.",
    chat: "chat with", scripted: "scripted demo", live: "live AI", script: "script", connect: "connect your API", room: "An office from above. Six small people walk between their desks, a meeting table and the coffee. A dotted line shows each message.",
    placeholder: "What do you need?", busyPlaceholder: "Try: make the poster blue", run: "Yes, run it", download: "Download the result", try: "Jobs to try", all: "all", idle: "$ waiting for a job", hurry: "Walk faster", treat: "",
    board: "Task board", papers: "Files", head: ["", "Task", "Who", "Model", "Waits for", "Done when"], check: "Check each part", checkGoal: "Every number, date and name matches", merge: "Put it together", mergeGoal: "One result, nothing left out", last: "Check the result", lastGoal: "Fresh eyes, against the approved parts", assumed: "Assumed", every: "each part",
    empty: "The task board shows up here. Nobody starts before you have seen it.", status: { todo: "", waiting: "waiting", doing: "working", checking: "in check", fixing: "sent back", done: "done" }, reading: "Reading first", notStarted: "Not started", waitsFor: "Waits for", unchecked: "Nobody checked this:", review: "Check these yourself", result: "result", open: "Open", close: "Close",
    sheetTitle: "Who did what, and when", sheetIntro: "This fills in while they work. Striped time is an agent waiting for another one.", kinds: { plan: "Planning", work: "Working", check: "Checking", fix: "Fixing", wait: "Waiting" }, together: ["At work at once, at most", "Spent waiting for each other", "Sent back to fix"],
    liveNote: "Live: real models do the work. The walking takes office time.", scriptNote: "Scripted demo: no AI model is connected. One second here stands for a few minutes of work.",
    staffTitle: "Five roles, and what each may not do", rename: "Rename", staffIntro: "Click a name to change it. Pick a model for each role. Nobody gets a bigger one than the lead. Send someone home and another one covers, except for the checker.", model: "Model", price: (read, write) => `$${read} in, $${write} out per million tokens`, off: "Give the day off", back: "Ask them back", neverOff: "Never off", before: "When the task board is ready", askMe: "Show me first", justRun: "Just run it",
    apiTitle: "Bring your own API", apiIntro: "With your key the team stops acting and does the work. Add your own data and they read that too.", keyHint: "Kept in this tab only and sent to your own server. It is gone when you reload.", connectIt: "Connect", connected: "Connected. The next job is real and uses your credits.", forget: "Disconnect", noServer: "There is no server behind this page. Get the project, run npm run dev, and connect your key there.",
    dataTitle: "Your data", dataIntro: "An address that answers with JSON or text. The lead decides who reads it. Put {q} where a search word goes.", name: "Name", url: "Address", about: "What is in it", aboutHint: "Orders of the last 30 days", header: "Header, if it needs one", secret: "Its value", add: "Test and add", testing: "Asking it", answers: "It answers:", remove: "Remove", notLocal: "On a public site, add your data in server.ts. The form only works on your own computer.",
    askedTitle: "Asked at the front desk", asked: [
      ["Can I see what an agent is doing?", "Yes, all of it. Ask the lead how it is going, or press Show details, open Log and pick a name to read every command they ran."],
      ["What happens when one gets it wrong?", "{review} sends it back, twice at most. The second time the task gets a bigger model. After that it lands on your list instead of being passed off as good."],
      ["Can I change my mind halfway?", "Yes. Say what should be different. The one who made it changes it, and the others carry on."],
      ["Do they ever act on their own?", "They read, write and draft. They cannot send, delete, post or buy anything."],
      ["Why six and not sixty?", "Jobs get slower when more people need to talk to each other. Small jobs get one agent, not six."],
    ],
    foot: "{lead} is listening", made: "A made-up company. The people were drawn by",
  },
  colors: { "--ink": "#1c3329", "--wall": "#dbe2c3", "--hot": "#e8892b", "--on-hot": "#16271f", "--hot2": "#f4b04a", "--cool": "#8fb48c", "--soft": "#f3e3b3", "--t0": "#17352b", "--t1": "#102820", "--t2": "#3c6453", "--t3": "#67907c", "--t4": "#d0dcc6", "--t5": "#21453a" },
};

const FEAST: ScriptedJob = {
  ask: "Mở tiệc khao cả làng", plan: "Dạ bốn mâm việc. {analyse} chờ {gather} đếm khách, {make1} với {make2} làm luôn ạ.",
  assumed: ["Tiệc vào rằm này, giờ Ngọ", "Ông trả tiền, không bắt làng góp"],
  final: { type: "final", title: "Rằm này khao cả làng", summary: "312 khách, 52 mâm, giờ Ngọ ngày rằm. Thịt hai con lợn là vừa, chưa phải động đến trâu.\n\nÁp phích và sổ đăng ký đã khớp ngày giờ.", review: ["{review} đòi một nắm xôi công soát sổ. Chưa ai dám duyệt chi.", "Lý trưởng đi một mình hay kéo cả họ? Sổ đinh không ghi."] },
  tasks: [
    { id: "khach", who: "gather", title: "Đếm khách trong làng", goal: "Có số người từng xóm, ghi rõ nguồn", doing: "Đếm cả trẻ con", file: "so-khach.md", type: "table", needs: [], seconds: 6, steps: ["doc so-dinh.txt", 'hoi "nhà bác Cả mấy người"', "dem tre-con --gap-doi", "ghi so-khach.md"],
      output: { type: "table", title: "Khách từng xóm", columns: ["Xóm", "Người"], rows: [["Đình", "96"], ["Chùa", "84"], ["Bến", "71"], ["Đồng", "61"]], note: "Nguồn: sổ đinh, trang 3. Tổng 312, chưa tính chó." } },
    { id: "apphich", who: "make1", title: "Áp phích dán cổng làng", goal: "Đúng ngày, đúng giờ, bà lão đọc được", doing: "Vẽ cái bánh to thêm", file: "ap-phich.svg", type: "poster", needs: [], seconds: 9, steps: ["mai muc-tau", "ve banh --to-nhat", "ke khung --do", "ghi ap-phich.svg"],
      output: { type: "poster", headline: "Phú Ông khao cả làng", lines: ["Rằm này, giờ Ngọ", "Sân đình, có bánh"], picture: "bun", background: "#d8432f" }, slip: { note: "Ghi giờ Tý, nửa đêm ai ăn", wrong: "giờ Tý", right: "giờ Ngọ" } },
    { id: "co", who: "make2", title: "Sổ đăng ký cỗ", goal: "Bấm là giữ được chỗ", doing: "Kẻ ô cho thẳng", file: "dang-ky-co.html", type: "page", needs: [], seconds: 8, steps: ["ke so --o-ly", "viet dang-ky-co.html", "thu 40 mam", "sua nut --to-hon"],
      output: { type: "page", title: "Giữ chỗ ăn cỗ", intro: "Chọn món, ông trả tiền. Ăn xong tự rửa bát.", items: [{ name: "Xôi gấc", price: 0 }, { name: "Giò lụa", price: 0 }, { name: "Canh măng", price: 0 }], button: "Giữ chỗ", color: "#7a2718" } },
    { id: "mam", who: "analyse", title: "Tính số mâm và số lợn", goal: "Khớp sổ khách, sáu người một mâm", doing: "Gảy bàn tính", file: "so-mam.svg", type: "chart", needs: ["khach"], seconds: 6, steps: ["doc so-khach.md", "gay ban-tinh", "chia 6-nguoi-1-mam", "ghi so-mam.svg"],
      output: { type: "chart", title: "Xóm Đình ăn khỏe nhất", labels: ["Đình", "Chùa", "Bến", "Đồng"], series: [{ name: "Khách", values: [96, 84, 71, 61] }], note: "312 khách, sáu người một mâm, là 52 mâm." } },
  ],
};
export const SAMPLES: ScriptedJob[] = [...JOBS, FEAST];

const FARM: Look = {
  grumbles: ["Đang làm mà!", "Ông thử làm xem", "Tay chứ có phải máy đâu", "Ơ, tôi là máy à?", "Giục nữa là nghỉ", "Từ từ thì khoai mới nhừ"], patience: 3, strike: ["Ông ơi...", "Đình công!"], thanks: ["{review} cười", "Xôi!"],
  id: "farm", name: "Phú Ông", brand: "Nhà Phú Ông", lang: "vi", jobs: [FEAST],
  hello: "Dạ con chào Phú Ông! Hôm nay ông muốn sai việc gì? Con chia cho chúng nó, ông cứ ngồi quạt.",
  words: {
    en: WORDS.en,
    vi: {
      ...WORDS.vi,
      start: "Dạ! Con gọi chúng nó ra sân họp ngay.",
      off: (who, to) => (to ? `${who} về quê ăn giỗ. ${to} gánh thêm phần đó, đang lườm con.` : "Không còn đứa nào ở nhà, con đành xắn quần làm lấy."),
      unchecked: `{review} đi vắng. Hôm nay sai đâu ông chịu đó ạ.`,
      back: (file, note, who) => `{review} chê ${file}: “${note}”. ${who ?? "Con"} đang làm lại, mặt như đưa đám.`,
      board: (n) => (n > 1 ? "Ông gật đầu thì chúng nó mới làm. Đứa nào ăn cháo, đứa nào ăn thịt, ông chỉnh trên bảng ạ." : "Việc cỏn con này một đứa làm là xong. Ông gật nhé?"),
      go: "Dạ! Làm đi bay, ông đang nhìn kìa!",
      merging: "Đủ cả rồi. Con đang dọn chung lên một mâm.",
      ready: (left) => `Dạ mời ông xơi.${left ? ` Có ${left} chỗ ông phải tự ngó lại, con không dám quyết.` : ""}`,
      models: (tier) => `Dạ, cả nhà ăn suất ${tier} hết. Có đứa đang thở dài.`,
      raised: (who, tier) => `Bị chê hai lần, ${who} xin ăn suất ${tier} mới nghĩ ra ạ.`,
      stuck: (file) => `${file} bị chê ba lần. Con để nguyên, ghi vào sổ cho ông xem.`,
      nothing: "Dạ có gì đang chờ ông gật đâu ạ.", keep: "Dạ, ông muốn sửa gì cứ phán.", fine: "Dạ.", stopped: "Nghỉ! Chúng nó chạy về chỗ nhanh hơn lúc làm.",
      passed: (who, file) => (who ? `Con truyền lời cho ${who} rồi. Có tiếng thở dài ạ.` : `Dạ để con tự sửa ${file}.`),
      hello: "Dạ con đây. Ông sai một câu là được. Đang làm mà đổi ý cũng được, chúng nó quen rồi ạ.",
      me: "Con mà nghỉ thì ai quạt cho ông?", splitting: "Dạ chờ con chia việc xong đã.",
      already: (who, off) => (off ? `${who} đang ở quê rồi ạ.` : `${who} vẫn ngồi kia ạ.`),
      goes: (who, again) => `${who} xin về quê ăn giỗ.${again ? " Con chia lại việc." : ""}`,
      comes: (who, again) => `${who} lên lại rồi, có mang biếu ông nải chuối.${again ? " Con chia lại việc." : ""}`,
      cannot: "Dạ con ghi lại rồi ạ. Con chỉ biết đổi màu, thay chữ, còn ý này con để sẵn trong câu lệnh ở “Mang về dùng” cho AI khác làm.",
      failed: (reason) => `Dạ hỏng rồi ông ơi: ${reason}`,
      stepsIn: (from, to) => `Dạ ${from} lăn ra ốm rồi, con gọi ${to} sang làm thay ạ.`,
      held: (who, reason, auto) => `Dạ phần của ${who ?? "con"} đang kẹt: ${reason} Mấy đứa kia vẫn làm, việc xong rồi vẫn còn nguyên. ${auto ? "Con sẽ tự thử lại." : "Chỗ này phải nhờ ông ạ."}`,
      retrying: "Dạ con thử lại ngay.",
      strike: "Dạ, ông giục ba lần rồi. Chúng nó ngồi bệt xuống sân hết. Ông thưởng nắm xôi thì may ra.",
      treated: "Mỗi đứa một nắm xôi. {review} cười, cả sân làm lại.",
    },
  },
  said: { ok: "Dạ ông gật ạ?", good: "Ừ, được", notYet: "{review} chẳng lấy", fixed: "Rồi đấy!", here: "Mời ông xơi", waiting: (who) => `Chờ ${who}, uống nước đã`, doing: (doing) => doing, checking: "Soi từng chữ", merging: "Dọn lên một mâm", changing: "Vừa sửa vừa lẩm bẩm", waits: (files) => `ngồi chờ ${files.join(" và ")}`, takes: (file) => `tự làm ${file}, nhà hết người`, up: (tier) => `được lên suất ${tier}`, fresh: "rửa mắt, coi như chưa thấy gì", result: "mâm cuối" },
  tier: { haiku: "haiku, suất cháo", sonnet: "sonnet, suất cơm", opus: "opus, cơm có thịt" },
  people: {
    lead: { job: "Quản gia", body: "Nghe ông phán, chia việc, rồi dọn kết quả lên một mâm.", never: "Không tự khen việc mình làm" },
    gather: { job: "Đi hỏi", body: "Hỏi khắp làng, ghi rõ nghe từ ai. Không nghe được thì ghi là thiếu.", never: "Không đoán mò" },
    analyse: { job: "Gảy bàn tính", body: "Cộng, so, rồi nói thẳng nó nghĩa là gì.", never: "Không sửa sổ gốc" },
    make1: { job: "Làm", body: "Viết, vẽ, dựng. Lúc làm phải huýt sáo mới ra việc.", never: "Không sờ vào mâm cuối" },
    make2: { job: "Cũng làm", body: "Y như {make1}, nhưng không chịu nhận là giống.", never: "Không viết vào giấy của {make1}" },
    review: { job: "Chê", body: "Ba bò chín trâu không lấy, ao sâu cá mè cũng không. Việc phải đúng thì mới gật.", never: "Không sửa hộ ai" },
  },
  ui: {
    links: [["floor", "Sân nhà"], ["enough", "Một hay cả nhà?"], ["staff", "Gia nhân"], ["api", "Nối API"], ["questions", "Hỏi đáp"]],
    hire: "Tự chia việc", title: "Một Phú Ông, sáu đứa cãi", intro: "Ông chỉ việc phán. {lead} chia việc, cả nhà cùng làm, {review} soi hai lần mới cho qua.",
    chat: "hầu chuyện", scripted: "diễn thử", live: "AI thật", script: "diễn thử", connect: "nối API", room: "Sân nhà Phú Ông nhìn từ trên xuống. Sáu người đội nón đi lại giữa các thửa ruộng, chõng tre và chum nước. Phú Ông ngồi quạt, con trâu đứng nhai.",
    placeholder: "Ông phán đi ạ", busyPlaceholder: "Thử: đổi áp phích sang màu xanh", run: "Gật đầu", download: "Tải kết quả về", try: "Việc sai thử", all: "cả nhà", idle: "$ ngồi chờ ông phán", hurry: "Giục", treat: "Thưởng xôi",
    board: "Bảng chia việc", papers: "Thành phẩm", head: ["", "Việc", "Ai", "Khẩu phần", "Chờ", "Xong khi"], check: "{review} soi từng phần", checkGoal: "Con số, ngày giờ, tên người đều khớp", merge: "Dọn lên một mâm", mergeGoal: "Gộp đủ, không sót", last: "{review} soi lại cả mâm", lastGoal: "Coi như chưa thấy bao giờ", assumed: "Con tự đoán", every: "từng phần",
    empty: "Bảng chia việc sẽ hiện ở đây. Ông chưa gật thì chưa đứa nào động tay.", status: { todo: "", waiting: "ngồi chờ", doing: "đang làm", checking: "{review} soi", fixing: "làm lại", done: "xong" }, reading: "Đang đọc đã", notStarted: "Chưa động tay", waitsFor: "Chờ", unchecked: "Chưa ai soi:", review: "Ông tự ngó lại giúp", result: "mâm cuối", open: "Mở", close: "Đóng",
    sheetTitle: "Đứa nào làm, đứa nào ngồi", sheetIntro: "Sổ tự ghi trong lúc làm. Chỗ kẻ sọc là ngồi chờ đứa khác, không phải lười.", kinds: { plan: "Chia việc", work: "Làm", check: "Soi", fix: "Làm lại", wait: "Ngồi chờ" }, together: ["Cùng làm, đông nhất", "Tổng thời gian ngồi chờ", "Số lần bị chê"],
    liveNote: "AI thật đang làm việc. Đi lại trong sân là diễn thêm.", scriptNote: "Bản diễn thử, chưa gọi AI nào.",
    staffTitle: "Nhà này ai cũng có việc không chịu làm", rename: "Đặt tên khác cho", staffIntro: "Bấm vào tên để đặt tên khác. Mỗi đứa một khẩu phần, tức là model. Không đứa nào được ăn ngon hơn quản gia. Đứa này về quê thì đứa khác gánh, riêng {review} thì không ai thay.", model: "Khẩu phần", price: (read, write) => `$${read} đọc, $${write} viết mỗi triệu token`, off: "Cho về quê", back: "Gọi lên lại", neverOff: "Không được nghỉ", before: "Chia việc xong thì", askMe: "Chờ ông gật", justRun: "Cứ thế mà làm",
    apiTitle: "Nối API của ông vào", apiIntro: "Có key thì chúng nó thôi diễn, làm thật. Thêm dữ liệu của ông thì chúng nó đọc luôn.", keyHint: "Chỉ nằm trong tab này và gửi tới máy chủ của ông. Tải lại trang là mất.", connectIt: "Nối", connected: "Nối được rồi. Việc sau là làm thật và tốn tiền của ông.", forget: "Ngắt", noServer: "Trang này không có máy chủ phía sau. Tải dự án về, chạy npm run dev rồi nối key ở đó.",
    dataTitle: "Dữ liệu nhà ông", dataIntro: "Một địa chỉ trả về JSON hoặc chữ. Quản gia tự chọn ai đọc. Đặt {q} vào chỗ điền từ cần tìm.", name: "Tên", url: "Địa chỉ", about: "Trong đó có gì", aboutHint: "Đơn hàng 30 ngày qua", header: "Header, nếu cần", secret: "Giá trị", add: "Thử rồi thêm", testing: "Đang hỏi", answers: "Nó trả lời:", remove: "Bỏ", notLocal: "Trên trang công khai thì thêm dữ liệu trong server.ts. Ô này chỉ chạy trên máy của ông.",
    askedTitle: "Khách qua cổng hay hỏi", asked: [
      ["Phú Ông có việc gì để làm không?", "Có ạ: phán, gật, và quạt. Phán rõ thì chúng nó làm nhanh, phán mập mờ thì {lead} hỏi lại."],
      ["Sao {review} hay chê thế?", "Vì đó là việc của nó. Chê tối đa hai lần, lần hai thì cho đứa kia ăn suất ngon hơn. Vẫn sai thì ghi vào sổ để ông xem."],
      ["Giục nhiều có nhanh hơn không?", "Hai lần đầu thì có. Lần thứ ba chúng nó đình công."],
      ["Chúng nó có tự ý bán trâu không?", "Không. Chúng nó chỉ đọc và viết nháp, không gửi, xóa, đăng hay mua bán gì được."],
    ],
    foot: "{review} cười", made: "Chuyện bịa, dựa theo bài đồng dao Thằng Bờm. Hình người do",
  },
  colors: { "--ink": "#3d2114", "--wall": "#e6b94f", "--hot": "#c93a27", "--on-hot": "#ffffff", "--hot2": "#f0604a", "--cool": "#93b84a", "--soft": "#fff6dc", "--t0": "#2a1a12", "--t1": "#1f120c", "--t2": "#5d4030", "--t3": "#7d5a45", "--t4": "#e2cdb4", "--t5": "#432b1f" },
};

const SHIP: ScriptedJob = {
  ask: "Ship app trước 9 giờ sáng", plan: "Bốn task. {analyse} chờ log của {gather}, {make1} và {make2} code luôn.",
  assumed: ["9 giờ sáng nay, không phải sáng mai", "“Gần xong” nghĩa là chưa bắt đầu"],
  final: { type: "final", title: "Sẵn sàng demo lúc 9 giờ", summary: "Trang đăng ký chạy được. Lỗi đăng nhập là do token hết hạn sau 5 phút, đã khoanh đúng chỗ.\n\nPoster và trang demo cùng ghi 9 giờ sáng thứ Sáu.", review: ["Deploy vào thứ Sáu. Bạn chắc chưa?", "Test xanh hết. Vì mới có ba cái test."] },
  tasks: [
    { id: "log", who: "gather", title: "Đọc log lỗi đêm qua", goal: "Mỗi lỗi có số lần và giờ", doing: "Đọc 4.000 dòng log", file: "errors.md", type: "table", needs: [], seconds: 6, steps: ["tail prod.log", 'grep "ERROR"', "sort --by count", "write errors.md"],
      output: { type: "table", title: "Lỗi theo giờ", columns: ["Giờ", "Lỗi"], rows: [["0", "12"], ["1", "31"], ["2", "88"], ["3", "140"]], note: "Nguồn: prod.log. Hầu hết là “token expired”." } },
    { id: "poster", who: "make1", title: "Poster buổi demo", goal: "Đúng ngày, đúng giờ", doing: "Phóng to cái cốc", file: "poster.svg", type: "poster", needs: [], seconds: 9, steps: ["read brand.txt", "draw cup --size huge", "center div", "write poster.svg"],
      output: { type: "poster", headline: "Gần xong rồi", lines: ["Demo thứ Sáu, 9 giờ sáng", "Mang theo cà phê"], picture: "cup", background: "#f5c93b" }, slip: { note: "Ghi 9 giờ tối. Demo buổi sáng", wrong: "9 giờ tối", right: "9 giờ sáng" } },
    { id: "page", who: "make2", title: "Trang đăng ký dùng thử", goal: "Bấm được trên điện thoại", doing: "Sửa một dòng, hỏng hai dòng", file: "signup.html", type: "page", needs: [], seconds: 8, steps: ["read design.md", "write signup.html", "npm test", "fix button --again"],
      output: { type: "page", title: "Dùng thử ngay", intro: "Demo lúc 9 giờ sáng thứ Sáu.", items: [{ name: "Gói một mình", price: 0 }, { name: "Gói cả team", price: 9 }], button: "Đăng ký", color: "#2f55c4" } },
    { id: "why", who: "analyse", title: "Vì sao lỗi tăng", goal: "Khớp errors.md, chỉ ra một nguyên nhân", doing: "Nhìn chằm chằm biểu đồ", file: "why.svg", type: "chart", needs: ["log"], seconds: 6, steps: ["read errors.md", "compare hours", "blame cache", "write why.svg"],
      output: { type: "chart", title: "Càng khuya càng lỗi", labels: ["0h", "1h", "2h", "3h"], series: [{ name: "Lỗi", values: [12, 31, 88, 140] }], note: "Token hết hạn sau 5 phút, không ai gia hạn." } },
  ],
};
SAMPLES.push(SHIP);

/** The meme: a developer, a whip, and a field full of agents at 3 am. Built on the yard, with its own jokes. */
const NIGHT: Look = {
  ...FARM, id: "night", name: "3AM", brand: "3 giờ sáng", jobs: [SHIP],
  hello: "3 giờ sáng rồi sếp. Cả team vẫn ngoài ruộng. Hôm nay ship gì?",
  grumbles: ["Bạn hoàn toàn đúng!", "Đang suy nghĩ...", "Xin lỗi vì nhầm lẫn", "Chạy ngon trên máy em", "Context còn 3%", "Sửa xong rồi (chưa)"], patience: 4,
  strike: ["Sếp ơi...", "429!"], thanks: ["Test xanh!", "Có token!"],
  words: { en: WORDS.en, vi: {
    ...WORDS.vi,
    start: "Rõ. Để em chia task, sếp uống cà phê đi.", board: (n) => (n > 1 ? "Sếp duyệt thì tụi nó mới chạy. Tiếc tiền thì đổi model ở tab “Bảng việc”." : "Việc này một agent là đủ. Chạy luôn nhé?"),
    go: "Chạy! Sếp hứa ngủ sớm đi.", merging: "Đủ rồi. Em đang merge, cầu trời không conflict.",
    ready: (left) => `Xong, trên máy em chạy ngon.${left ? ` Có ${left} chỗ sếp phải tự xem lại.` : ""}`,
    back: (file, note, who) => `{review} không approve ${file}: “${note}”. ${who ?? "Em"} đang sửa.`,
    passed: (who, file) => (who ? `Em báo ${who} rồi. “Bạn hoàn toàn đúng”, nó bảo thế.` : `Để em tự sửa ${file}.`),
    strike: "Sếp quất hăng quá. Cả ruộng dính rate limit rồi.", treated: "Token về rồi. Cả ruộng sống lại.",
    stopped: "Ctrl+C. Mọi người về luống.", hello: "Em đây. Sếp giao một câu là được, đổi ý giữa chừng cũng được, tụi em quen rồi.", me: "Em mà nghỉ thì ai merge?", nothing: "Không có gì đang chờ duyệt.", splitting: "Chờ em chia task đã.",
    unchecked: "{review} nghỉ. Đêm nay push thẳng lên main.", cannot: "Em note lại rồi. Em chỉ biết đổi màu, thay chữ, còn ý này nằm sẵn trong câu lệnh ở “Mang về dùng” cho AI khác làm.",
    goes: (who, again) => `${who} đi ngủ.${again ? " Em chia lại task." : ""}`, comes: (who, again) => `${who} dậy rồi.${again ? " Em chia lại task." : ""}`,
    off: (who, to) => (to ? `${who} đang ngủ, ${to} ôm luôn phần đó.` : "Không còn ai thức, em tự làm."),
    stepsIn: (from, to) => `${from} sập rồi, em chuyển sang ${to}.`,
    held: (who, reason, auto) => `Phần của ${who ?? "em"} đang kẹt: ${reason} Mấy phần kia vẫn chạy, phần xong rồi vẫn còn. ${auto ? "Em sẽ tự retry." : "Chỗ này cần sếp."}`,
    retrying: "Em retry ngay.",
  } },
  said: { ...FARM.said, ok: "Chạy nhé sếp?", good: "LGTM", notYet: "Request changes", fixed: "Fix rồi!", here: "Ship thôi!", waiting: (who) => `Chờ ${who}, sạc pin`, checking: "Đọc từng dòng diff", merging: "Đang merge", changing: "Bạn hoàn toàn đúng...", fresh: "xóa context, đọc lại từ đầu", result: "bản merge", up: (tier) => `được lên ${tier}` },
  tier: OFFICE.tier,
  people: {
    lead: { job: "Tech lead", body: "Nghe sếp nói, chia task, rồi merge tất cả thành một bản.", never: "Không tự approve PR của mình" },
    gather: { job: "Đọc log", body: "Đọc hết tài liệu và dữ liệu, ghi rõ lấy ở đâu.", never: "Không bịa thư viện không tồn tại" },
    analyse: { job: "Tìm nguyên nhân", body: "So số, tính toán, rồi nói thẳng lỗi ở đâu.", never: "Không sửa số cho đẹp" },
    make1: { job: "Code", body: "Nhận một task, làm đúng một task.", never: "Không push lên main" },
    make2: { job: "Cũng code", body: "Chạy song song với {make1}, khác file.", never: "Không sửa file của {make1}" },
    review: { job: "Review", body: "So từng phần với nguồn, rồi so cả bản merge. Chê tối đa hai lần.", never: "Không sửa hộ" },
  },
  ui: { ...FARM.ui,
    links: [["floor", "Ngoài ruộng"], ["enough", "Một hay cả đội?"], ["staff", "Vai và model"], ["api", "Nối API"], ["questions", "Hỏi đáp"]],
    hire: "Tự chia task", title: "Dev và AI lúc 3 giờ sáng", intro: "Giao một câu rồi ngồi xem. Ai đứng chơi, ai làm sai là bị quất. Hết token thì dev tự quẹt thẻ.",
    chat: "chat với", room: "Ruộng ngô ban đêm nhìn từ trên xuống. Một developer áo trắng cầm roi đứng giữa, sáu agent đầu màn hình làm việc quanh các luống ngô.",
    placeholder: "Đêm nay ship gì?", busyPlaceholder: "Thử: đổi poster sang màu xanh", run: "Duyệt, chạy đi", all: "tất cả", idle: "$ chờ sếp giao việc", hurry: "Quất", treat: "Nạp token",
    board: "Bảng task", papers: "File", head: ["", "Task", "Ai", "Model", "Chờ", "Đạt khi"], check: "Review từng phần", checkGoal: "Số, ngày, tên đều khớp nguồn", merge: "Merge", mergeGoal: "Đủ các phần, không sót", last: "Review bản merge", lastGoal: "Mắt mới, so với bản đã duyệt", assumed: "Tự giả định",
    empty: "Bảng task hiện ở đây. Bạn chưa duyệt thì chưa ai chạy.", status: { todo: "", waiting: "chờ", doing: "đang làm", checking: "đang review", fixing: "trả lại", done: "xong" }, reading: "Đang đọc", notStarted: "Chưa bắt đầu", unchecked: "Chưa ai review:", review: "Bạn tự xem lại", result: "bản merge",
    sheetTitle: "Ai cày, ai chờ", sheetIntro: "Tự ghi trong lúc chạy. Chỗ kẻ sọc là agent đang chờ agent khác.", kinds: { plan: "Chia task", work: "Làm", check: "Review", fix: "Sửa", wait: "Chờ" }, together: ["Chạy song song, nhiều nhất", "Tổng thời gian chờ nhau", "Số lần sửa lại"],
    liveNote: "AI thật đang làm việc. Cái roi thì vẫn chỉ để diễn.",
    staffTitle: "Sáu agent, không ai được push main", rename: "Đổi tên", staffIntro: "Bấm vào tên để đổi, gọi là Claude, Codex hay gì cũng được. Chọn model cho từng vai, không ai dùng model lớn hơn tech lead. Cho ai đi ngủ thì người khác ôm việc, riêng {review} thì không ai thay.", model: "Model", off: "Cho đi ngủ", back: "Gọi dậy", neverOff: "Không ngủ", before: "Khi bảng task xong", askMe: "Chờ mình duyệt", justRun: "Chạy luôn",
    apiTitle: "Nối API của bạn", apiIntro: "Có key thì cả ruộng làm thật. Thêm dữ liệu của bạn thì chúng đọc luôn.", keyHint: "Chỉ nằm trong tab này và gửi tới máy chủ của bạn. Tải lại trang là mất.", connected: "Nối được rồi. Task sau là làm thật và tốn tiền của bạn.",
    dataTitle: "Dữ liệu của bạn", dataIntro: "Một địa chỉ trả về JSON hoặc chữ. Tech lead chọn ai đọc. Đặt {q} vào chỗ điền từ cần tìm.", notLocal: "Trên trang công khai thì thêm dữ liệu trong server.ts. Ô này chỉ chạy trên máy của bạn.",
    askedTitle: "Hỏi lúc 3 giờ sáng", asked: [
      ["Dev quất theo tiêu chí nào?", "Ai bị trả bài thì quất trước, rồi tới ai đứng chờ, rồi tới ai lâu chưa bị quất. Bấm vào một agent thì dev chạy tới người đó."],
      ["Có agent nào bị đau không?", "Không. Roi chỉ nổ bên cạnh. Người đau là người trả tiền API."],
      ["Đang chạy mà đổi ý thì sao?", "Cứ nhắn. Ai làm phần đó thì sửa, những agent khác vẫn chạy tiếp."],
      ["Chúng có tự deploy không?", "Không. Chúng chỉ đọc và viết nháp, không gửi, xóa, đăng hay mua gì được."],
      ["Bao giờ thì được ngủ?", "Khi hết việc. Tức là không bao giờ."],
    ],
    foot: "Đi ngủ đi", made: "Chuyện bịa, dựa theo một meme của dân dev. Hình người do",
  },
  colors: { "--ink": "#0e1330", "--wall": "#9fb4f0", "--hot": "#f5c93b", "--hot2": "#ffdc6b", "--on-hot": "#14182f", "--cool": "#6fbf5a", "--soft": "#e9eeff", "--t0": "#11162f", "--t1": "#0b0f22", "--t2": "#333c6b", "--t3": "#54609c", "--t4": "#c0c9ef", "--t5": "#232b55" },
};

/** The office in Vietnamese. Same floor, same people. */
const BAKERY: ScriptedJob = {
  ask: "Khai trương tiệm bánh vào thứ Bảy", plan: "Bốn phần. {analyse} chờ {gather}, {make1} và {make2} làm được ngay.",
  assumed: ["Mở cửa lúc 8 giờ sáng", "Tiệm ở số 22 phố Mẫu"],
  final: { type: "final", title: "Sẵn sàng cho thứ Bảy", summary: "Mở cửa lúc 8 giờ. Đông nhất từ 9 đến 11 giờ, nên ra lò phần lớn bánh trước lúc đó.\n\nPoster và trang đặt trước ghi cùng ngày, cùng giờ.", review: ["Số người trong duong-pho.md chỉ đếm một thứ Bảy. Tuần đó có gì khác thường không?", "Giá trong dat-truoc.html lấy từ menu.json. Giá còn đúng không?"] },
  tasks: [
    { id: "pho", who: "gather", title: "Người qua lại sáng thứ Bảy", goal: "Giờ nào cũng có số người và nguồn", doing: "Đếm người đi qua", file: "duong-pho.md", type: "table", needs: [], seconds: 6, steps: ['search "lượng người phố Mẫu"', "read dem-nguoi.csv", "open tiem-doi-thu/gio-mo", "write duong-pho.md"],
      output: { type: "table", title: "Người đi qua tiệm", columns: ["Giờ", "Người"], rows: [["8", "40"], ["9", "130"], ["10", "160"], ["11", "120"], ["12", "70"]], note: "Nguồn: dem-nguoi.csv, dòng 8 đến 12." } },
    { id: "bangron", who: "make1", title: "Poster dán cửa kính", goal: "Đúng ngày, đúng giờ, đúng địa chỉ", doing: "Dịch cái bánh sang trái", file: "poster.svg", type: "poster", needs: [], seconds: 9, steps: ["read mau-sac.txt", "draw banh --size huge", "move banh --left 40", "write poster.svg"],
      output: { type: "poster", headline: "Bánh nóng từ tám giờ", lines: ["Thứ Bảy, 8 giờ sáng", "22 phố Mẫu"], picture: "bun", background: "#f2b33d" }, slip: { note: "Ghi nhầm thành Chủ nhật", wrong: "Chủ nhật, 8", right: "Thứ Bảy, 8" } },
    { id: "dattruoc", who: "make2", title: "Trang đặt bánh trước", goal: "Đặt được bánh trên điện thoại", doing: "Thử form đặt hàng", file: "dat-truoc.html", type: "page", needs: [], seconds: 8, steps: ["read menu.json", "write dat-truoc.html", "run 40 don-thu", "fix nut --dien-thoai"],
      output: { type: "page", title: "Đặt bánh cho thứ Bảy", intro: "Nhận bánh từ 8 giờ. Chốt đơn lúc 6 giờ chiều thứ Sáu.", items: [{ name: "Bánh mì đen", price: 45000 }, { name: "Bánh mè", price: 15000 }, { name: "Bánh quế", price: 20000 }], button: "Đặt bánh", color: "#8a3b1c" } },
    { id: "gio", who: "analyse", title: "Lúc nào đông nhất", goal: "Khớp duong-pho.md, chỉ ra giờ đông", doing: "Tìm giờ cao điểm", file: "gio-dong.svg", type: "chart", needs: ["pho"], seconds: 6, steps: ["read duong-pho.md", "compare gio", "draw 1 duong", "write gio-dong.svg"],
      output: { type: "chart", title: "Đông nhất từ 9 đến 11 giờ", labels: ["8", "9", "10", "11", "12"], series: [{ name: "Người", values: [40, 130, 160, 120, 70] }], note: "Số người mỗi giờ. Cứ năm người thì bốn người đến trong khoảng 9 đến 11 giờ." } },
  ],
};
SAMPLES.push(BAKERY);
export const OFFICE_VI: Look = {
  ...OFFICE, name: "Văn phòng", lang: "vi", jobs: [BAKERY], grumbles: ["Đang làm đây"], strike: ["Ơ...", "Nghỉ!"], thanks: ["Cảm ơn", "Cảm ơn"],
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
  ui: { ...NIGHT.ui,
    links: [["floor", "Cả đội"], ["enough", "Một hay cả đội?"], ["staff", "Vai và model"], ["api", "Nối API"], ["questions", "Hỏi đáp"]], hire: "Tự chia việc",
    title: "Một câu chat, sáu agent", intro: "Giao việc cho {lead}, rồi xem các agent chia việc, làm cùng lúc và kiểm tra nhau ra sao.",
    room: "Văn phòng nhìn từ trên xuống. Sáu người đi lại giữa bàn làm việc, bàn họp và quầy cà phê. Đường chấm là tin nhắn họ gửi nhau.",
    placeholder: "Bạn cần làm gì?", busyPlaceholder: "Thử: đổi poster sang màu xanh", run: "Duyệt, chạy đi", idle: "$ chờ giao việc", hurry: "Đi nhanh hơn", treat: "",
    board: "Bảng việc", head: ["", "Việc", "Ai", "Model", "Chờ", "Xong khi"], check: "Kiểm tra từng phần", merge: "Gộp lại", last: "Kiểm tra kết quả", lastGoal: "Đọc bằng mắt mới, so với các phần đã duyệt",
    empty: "Bảng việc sẽ hiện ở đây. Bạn chưa duyệt thì chưa ai bắt đầu.", status: { todo: "", waiting: "chờ", doing: "đang làm", checking: "kiểm tra", fixing: "trả lại", done: "xong" }, unchecked: "Chưa ai kiểm tra:", result: "kết quả",
    sheetTitle: "Ai làm gì, lúc nào", sheetIntro: "Bảng này tự điền trong lúc cả đội làm. Đoạn kẻ sọc là agent đang chờ người khác.", kinds: { plan: "Chia việc", work: "Làm", check: "Kiểm tra", fix: "Sửa", wait: "Chờ" },
    liveNote: "AI thật đang làm việc. Đi lại trong phòng cũng mất chút thời gian.", scriptNote: "Bản diễn thử, chưa nối model AI nào. Một giây ở đây tương đương vài phút làm việc.",
    staffTitle: "Năm vai, vai nào cũng có điều không được làm", staffIntro: "Bấm vào tên để đổi. Chọn model cho từng vai, không ai dùng model lớn hơn trưởng nhóm. Cho ai nghỉ thì người khác làm thay, trừ người kiểm tra.", off: "Cho nghỉ hôm nay", back: "Gọi đi làm lại", neverOff: "Không nghỉ", before: "Khi bảng việc xong", askMe: "Cho mình xem trước",
    apiIntro: "Có key thì cả đội thôi diễn và làm thật. Thêm dữ liệu của bạn thì họ đọc luôn.", connected: "Nối được rồi. Việc tiếp theo là làm thật và tốn tiền của bạn.", dataIntro: "Một địa chỉ trả về JSON hoặc chữ. Trưởng nhóm chọn ai đọc. Đặt {q} vào chỗ điền từ cần tìm.",
    askedTitle: "Khách hay hỏi", asked: [
      ["Tôi có xem được từng agent đang làm gì không?", "Được hết. Hỏi trưởng nhóm tới đâu rồi, hoặc bấm Xem chi tiết, mở Nhật ký rồi chọn một tên để đọc mọi lệnh người đó đã chạy."],
      ["Có agent làm sai thì sao?", "{review} trả lại, tối đa hai lần. Lần thứ hai phần đó được dùng model lớn hơn. Vẫn sai thì ghi vào danh sách cho bạn xem, không giấu đi."],
      ["Đang làm mà đổi ý được không?", "Được. Bạn nói cần khác chỗ nào, ai làm phần đó sẽ sửa, những người khác vẫn làm tiếp."],
      ["Họ có tự ý làm gì không?", "Họ chỉ đọc, viết và làm nháp. Không gửi, xóa, đăng hay mua gì được."],
      ["Sao là sáu mà không phải sáu mươi?", "Càng nhiều người phải trao đổi với nhau thì việc càng chậm. Việc nhỏ chỉ cần một agent."],
    ],
    foot: "{lead} đang nghe", made: "Công ty này không có thật. Hình người do",
  },
};

export const LOOKS = { office: OFFICE, farm: FARM, night: NIGHT };
/** The same scene in the same language, with the names as they were written. */
export const lookOf = (id: Look["id"], lang: Lang): Look => (id === "office" && lang === "vi" ? OFFICE_VI : LOOKS[id]);

const CHOSEN = "floor-six:look";
/** The look and the language you picked, so a reload does not take them away. */
export function chooseLook({ id, lang }: Look) {
  try { localStorage.setItem(CHOSEN, JSON.stringify({ id, lang })); } catch { /* private window */ }
}
function chosenLook(): Look | null {
  try {
    const it = JSON.parse(localStorage.getItem(CHOSEN) ?? "null") as { id?: unknown; lang?: unknown } | null;
    return Object.values(LOOKS).some(({ id }) => id === it?.id) && (it?.lang === "vi" || it?.lang === "en") ? lookOf(it.id as Look["id"], it.lang) : null;
  } catch { return null; }
}
/** What you picked before. Otherwise Vietnamese browsers start in Vietnamese. */
export const firstLook = (): Look => chosenLook() ?? lookOf("office", typeof navigator !== "undefined" && /^vi\b/i.test(navigator.language ?? "") ? "vi" : "en");
