import type { Lang } from "../team/jobs";
import { modelId } from "../team/cost";
import type { Plan } from "../team/director";
import type { OwnPlan, OwnType } from "../team/own";
import type { Step } from "../team/cost";
import { named, type Kind } from "../team/staff";

/** Everything the page says to explain how a team of agents works. */
type Lesson = {
  guide: string; idle: string; steps: [string, string][]; pause: string; go: string;
  flow: string; splits: string; checks: string; nobody: string; result: string; gets: string; blind: string; gives: string; why: string;
  request: string; slip: string; goal: string; yourChat: string; others: string; copy: string; copied: string; copyFailed: string; follow: string; tap: string;
  lead: { gets: string[]; blind: string[]; gives: string[]; why: string };
  review: { gets: string[]; blind: string[]; gives: string[]; why: string };
  final: { gets: string[]; blind: string[]; gives: string[]; why: string };
  side: string; waits: (files: string) => string;
  /** After a run: what happens without the checker? */
  bold: string; unchecked: string; again: string;
  own: {
    title: string; intro: string; ask: string; name: string; goal: string; goalHint: string; who: string; type: string; waits: string; add: string; full: string; remove: string; coach: string; fine: string; one: string; team: string; steps: (n: number) => string; run: string; copy: string; reset: string; live: string; script: string;
    kinds: Record<Kind, string>; types: Record<OwnType, string>; sample: OwnPlan;
    share: { share: string; copied: string; paste: string; byHand: string; peek: string; peekTitle: string; title: string; broken: string; close: string; watch: string; edit: string; back: string; first: string; then: string; together: (n: number) => string; noGoal: string; finish: string; unchecked: string };
  };
  makers: { title: string; intro: string; all: (name: string) => string; mix: string; noKey: string; missing: (name: string) => string; key: (name: string) => string; on: string; off: string; reads: string; server: string;
    pick: string; address: string; model: string; optionalKey: string; ollama: string; fillOllama: string; onlyLocal: string; installed: string; connectedHere: string; connectedOwn: string };
  stuck: { label: string; title: string; trying: string; next: (time: string) => string; yours: string; retry: string; stop: string; pick: string };
  cost: {
    byMaker: string; sizes: [string, string, string];
    tab: string; head: string[]; all: string; steps: Record<Step, string>; where: string; what: string; whatNote: string;
    empty: string; real: string; demo: string; more: string; noPrice: string; session: string;
  };
  enough: {
    title: string; intro: string; jobs: [string, boolean[]][]; try: string; parts: string; workers: string; fewer: string; more: string; part: string; needs: (n: number) => string; free: string;
    lanes: [string, string, string]; one: string; team: string; steps: (n: number) => string; asks: (n: number) => string; single: string; chain: string; faster: (saved: number) => string; slower: string; idle: (n: number) => string; note: string;
  };
};

const EN: Lesson = {
  guide: "What is happening", idle: "Give {lead} a job. Each step is explained here as it happens.",
  steps: [
    ["Split", "{lead} cuts the job into parts that do not overlap. Each part gets one owner and a goal someone else can check."],
    ["Your yes", "Look at the split before anyone starts. Changing the plan now is cheap, changing finished files is not."],
    ["Side by side", "Parts that need nothing from each other run at the same time. This is where a team saves time."],
    ["Check", "{review} did not make the work, so they read it with fresh eyes. Mistakes go back to the one who made them."],
    ["Put together", "{lead} gets the finished files, not the talk around them, and makes one result."],
    ["Your turn", "Read the list of things to check yourself. The team drafts, you decide."],
  ],
  pause: "Pause to read", go: "Carry on",
  flow: "Flow", splits: "Splits the job", checks: "Checks each part", nobody: "Nobody checks", result: "The result", gets: "Gets", blind: "Does not see", gives: "Hands over", why: "Why",
  request: "Your request", slip: "A slip", goal: "Done when", yourChat: "Your chat with {lead}", others: "Other parts:", copy: "Copy this plan as a prompt", copied: "Copied. Paste it into any AI tool that can start agents.", copyFailed: "The browser did not allow copying.", follow: "Follow the work", tap: "Pick anyone to see what they know.",
  lead: { gets: ["Your request", "The finished files, at the end"], blind: ["How each part was made"], gives: ["One slip for each part", "One result"], why: "One agent keeps the whole job in view, so the others only need their own part." },
  review: { gets: ["The goal", "The finished file", "What it was made from"], blind: ["Who made it, and how"], gives: ["A yes, or the worst mistake"], why: "Whoever made something tends to believe it. A separate checker has nothing to defend." },
  final: { gets: ["All finished files", "Problems nobody could fix"], blind: ["How each part was made"], gives: ["One result, and a list for you"], why: "The checker reads the whole once more, because parts can be right and still not fit together." },
  side: "It needs nobody else’s file, so it can start right away.", waits: (files) => `It is built on ${files}. Starting sooner would mean guessing.`,
  bold: "Run it again without {review}", unchecked: "Nobody checked this run. Open the files and look for the mistake that got through.", again: "Bring {review} back and run it again",
  own: {
    title: "Now you are the lead", intro: "This plan has a few mistakes in it. Fix them, or write your own, then send it to the floor and see how it goes.", ask: "What do you want to have at the end?", name: "Name of this part", goal: "Done when", goalHint: "Has 20 names, each with an address", who: "Who does it", type: "Makes a", waits: "Waits for", add: "Add a part", full: "Five parts is plenty. More parts means more to put together.", remove: "Remove part", coach: "Before you run it", fine: "Clear parts, goals someone can check, and no needless waiting. Run it.", one: "One agent", team: "This team", steps: (n) => `${n} steps`,
    run: "Run it on the floor", copy: "Copy as a prompt", reset: "Start over with the example", live: "Live AI is on. Paid makers use your credits; a model on your own computer is free.", script: "The floor plays every step. The content is a stand-in until you connect your API.",
    kinds: { gather: "Gathers", analyse: "Analyses", make: "Makes" }, types: { text: "Text", table: "Table", poster: "Poster", page: "Page" },
    share: {
      share: "Share this plan", copied: "Link copied", paste: "Paste it to a friend. The plan is inside the link, so nothing is uploaded.", byHand: "The browser did not allow copying. Take the link from here:", peek: "See what they will see", peekTitle: "What your friend will see",
      title: "Someone sent you a plan", broken: "This link is not complete. Ask for it to be sent again.", close: "Close", watch: "Watch it run", edit: "Change it", back: "Back to my own plan",
      first: "First", then: "Then", together: (n) => `${n} parts at the same time`, noGoal: "No goal given", finish: "{review} checks every part, and {lead} puts it all together.", unchecked: "{lead} puts it all together. Nobody checks it.",
    },
    sample: { ask: "A birthday party for 20 people", parts: [
      { id: "own-1", title: "Guest list", goal: "20 names, each with what they cannot eat", kind: "gather", type: "table", needs: [] },
      { id: "own-2", title: "Invitation", goal: "Looks nice", kind: "make", type: "poster", needs: ["own-1"] },
      { id: "own-3", title: "Menu", goal: "", kind: "analyse", type: "table", needs: ["own-2"] },
    ] },
  },
  makers: {
    title: "Mix the makers", intro: "Claude, GPT, Gemini, DeepSeek, GLM and models of your own can work on one team. A checker from another maker may catch what the first one overlooks.", all: (name) => `All ${name}`, mix: "Mix Claude, GPT and Gemini",
    noKey: "no key yet", missing: (name) => `There is no key for ${name} yet. Add it under “Your API”.`, key: (name) => `${name} API key`, on: "Connected", off: "Not connected", server: "with the key on the server",
    reads: "Each agent sends your request, its papers and its data to whoever runs its model: the company that makes it, or the address you typed for Other. A model on your own computer keeps them there. Jobs may use every maker that is connected.",
    pick: "Press a maker to connect it.", address: "Address", model: "Model name", optionalKey: "Key, if it needs one", ollama: "Any API that talks like OpenAI. Ollama: http://localhost:11434/v1", fillOllama: "Fill in Ollama", onlyLocal: "An address of your own only works when Floor Six runs on your computer.",
    installed: "Models there. Press one:", connectedHere: "Connected. The next job is real and runs on your own computer, with no credits used.", connectedOwn: "Connected. The next job is real and goes to the address for Other.",
  },
  stuck: { label: "stuck", title: "Waiting for a model", trying: "Trying again", next: (time) => `Tries again in ${time}`, yours: "This will not fix itself", retry: "Try now", stop: "Stop the job", pick: "Finished parts are kept. You can also add a key, or pick another model." },
  cost: {
    byMaker: "By maker", sizes: ["Small", "Medium", "Large"],
    tab: "Cost", head: ["Who", "Model", "Cost", "", "Calls", "Tokens read", "Tokens written"], all: "This job", steps: { plan: "Splitting", make: "First versions", check: "Checking", fix: "Fixing", merge: "Putting together", talk: "Your messages" },
    where: "Where the money goes", what: "The same tokens on one model", whatNote: "Another model would write a different number of tokens, so this only shows the difference in price.",
    empty: "Nothing used yet. A plan you wrote yourself costs nothing until the parts start.",
    real: "Counted by each maker, at their list prices. Tokens written include thinking. Your invoice has the final say. DeepSeek is counted at its peak price, so outside those hours it costs less.", demo: "An estimate. This is the scripted demo, so nothing is charged. It goes by the length of the texts and leaves out thinking, so a real run costs more.",
    more: "≥ means a call is still running, was cut off, or used a model without a known price.", noPrice: "no price known", session: "Spent since this page opened",
  },
  enough: {
    title: "Is one agent enough?", intro: "Often it is. Pick a job, or change the parts, and see who finishes first.",
    jobs: [["Rename a button", [false]], ["Plan a launch", [false, true, false, false]], ["Write a story, chapter by chapter", [false, true, true, true]], ["Read six contracts", [false, false, false, false, false, false]]],
    try: "Jobs to compare", parts: "Parts", workers: "Agents on the parts", fewer: "Fewer", more: "More", part: "Part", needs: (n) => `needs part ${n}`, free: "starts any time",
    lanes: ["Lead", "Agent", "Checker"], one: "One agent, unchecked", team: "The team, checked", steps: (n) => `${n} steps`, asks: (n) => `One agent can do it in a single request to the model. This floor makes at least ${n}: the split, every part, every check, putting it together and the last check. That costs more.`,
    single: "Use one agent. There is nothing to split, so the team only adds meetings.", chain: "Use one agent. Each part waits for the one before, so nobody can work side by side.", faster: (saved) => `Use a team. It is ${saved} steps faster, and every part gets checked.`, slower: "Use one agent for speed. The team spends more on splitting and checking than it saves.", idle: (n) => (n === 1 ? "One agent never gets a part. Leave them out." : `${n} agents never get a part. Leave them out.`),
    note: "A simple model: a part takes 4 steps, and splitting, each check and putting together take 1 each. Real jobs vary.",
  },
};

const VI: Lesson = {
  guide: "Chuyện gì đang diễn ra", idle: "Giao cho {lead} một việc. Mỗi bước sẽ được giải thích ở đây ngay lúc nó diễn ra.",
  steps: [
    ["Chia việc", "{lead} cắt việc thành các phần không chồng nhau. Mỗi phần có một người làm và một tiêu chí để người khác kiểm tra được."],
    ["Bạn duyệt", "Xem cách chia trước khi ai bắt đầu. Sửa kế hoạch lúc này rất rẻ, sửa cả loạt file đã xong thì không."],
    ["Làm song song", "Những phần không cần nhau thì chạy cùng lúc. Cả đội nhanh hơn một agent là nhờ chỗ này."],
    ["Kiểm tra", "{review} không làm ra phần đó nên đọc bằng mắt mới. Sai thì trả về đúng người đã làm."],
    ["Gộp lại", "{lead} chỉ nhận các file đã xong, không nhận chuyện bàn qua lại, rồi gộp thành một kết quả."],
    ["Đến lượt bạn", "Đọc danh sách những chỗ cần tự xem lại. Cả đội làm nháp, bạn là người quyết định."],
  ],
  pause: "Dừng để đọc", go: "Chạy tiếp",
  flow: "Sơ đồ", splits: "Chia việc", checks: "Kiểm tra từng phần", nobody: "Không ai kiểm tra", result: "Kết quả", gets: "Nhận được", blind: "Không thấy", gives: "Giao lại", why: "Vì sao",
  request: "Yêu cầu của bạn", slip: "Phiếu việc", goal: "Xong khi", yourChat: "Đoạn chat của bạn với {lead}", others: "Phần của người khác:", copy: "Chép kế hoạch này thành prompt", copied: "Đã chép. Dán vào công cụ AI nào gọi được nhiều agent là dùng được.", copyFailed: "Trình duyệt không cho chép.", follow: "Xem theo tiến độ", tap: "Bấm vào ai cũng được để xem người đó biết gì.",
  lead: { gets: ["Yêu cầu của bạn", "Các file đã xong, vào lúc cuối"], blind: ["Từng phần được làm ra thế nào"], gives: ["Mỗi phần một phiếu việc", "Một kết quả chung"], why: "Một agent nắm toàn bộ công việc, nên những agent khác chỉ cần biết phần của mình." },
  review: { gets: ["Tiêu chí của phần đó", "File đã xong", "Nguồn dùng để làm ra nó"], blind: ["Ai làm và làm thế nào"], gives: ["Đồng ý, hoặc lỗi nặng nhất"], why: "Người làm ra thường tin là mình đúng. Người kiểm tra riêng thì không có gì để bênh." },
  final: { gets: ["Mọi file đã xong", "Những lỗi chưa ai sửa được"], blind: ["Từng phần được làm ra thế nào"], gives: ["Một kết quả và danh sách cho bạn xem lại"], why: "Cả bản được đọc lại một lần nữa, vì từng phần đúng mà ghép vào vẫn có thể lệch nhau." },
  side: "Phần này không cần file của ai nên bắt đầu được ngay.", waits: (files) => `Phần này dựa trên ${files}. Làm sớm hơn thì chỉ có đoán.`,
  bold: "Chạy lại mà không có {review}", unchecked: "Lần này không ai kiểm tra. Mở các file ra và tìm lỗi đã lọt qua.", again: "Gọi {review} về rồi chạy lại",
  own: {
    title: "Giờ bạn làm trưởng nhóm", intro: "Kế hoạch này có vài lỗi. Sửa lại hoặc viết kế hoạch của bạn, rồi cho cả đội chạy thử xem sao.", ask: "Khi xong việc bạn muốn có gì?", name: "Tên phần việc", goal: "Xong khi", goalHint: "Đủ 20 tên, tên nào cũng có địa chỉ", who: "Ai làm", type: "Làm ra", waits: "Phải chờ", add: "Thêm một phần", full: "Năm phần là đủ. Càng nhiều phần thì gộp lại càng mất công.", remove: "Xóa phần", coach: "Trước khi chạy", fine: "Các phần rõ ràng, tiêu chí kiểm tra được, không ai chờ thừa. Chạy được rồi.", one: "Một agent", team: "Cả đội này", steps: (n) => `${n} bước`,
    run: "Cho cả đội chạy", copy: "Chép thành prompt", reset: "Làm lại từ ví dụ", live: "AI thật đang bật. Hãng trả phí sẽ trừ tiền của bạn; model chạy trên máy bạn thì miễn phí.", script: "Cả đội sẽ diễn đủ từng bước. Nội dung chỉ là bản mẫu cho tới khi bạn nối API.",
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
    noKey: "chưa có key", missing: (name) => `Chưa có key của ${name}. Thêm key ở phần nối API.`, key: (name) => `API key của ${name}`, on: "Đã nối", off: "Chưa nối", server: "bằng key trên máy chủ",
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
    jobs: [["Đổi tên một cái nút", [false]], ["Lên kế hoạch ra mắt", [false, true, false, false]], ["Viết truyện, từng chương một", [false, true, true, true]], ["Đọc sáu bản hợp đồng", [false, false, false, false, false, false]]],
    try: "Việc để so sánh", parts: "Số phần", workers: "Số agent làm các phần", fewer: "Bớt", more: "Thêm", part: "Phần", needs: (n) => `cần phần ${n}`, free: "làm lúc nào cũng được",
    lanes: ["Trưởng nhóm", "Agent", "Kiểm tra"], one: "Một agent, không ai kiểm tra", team: "Cả đội, có kiểm tra", steps: (n) => `${n} bước`, asks: (n) => `Một agent có thể làm trong một lần gọi model. Cả đội ở đây gọi ít nhất ${n} lần: chia việc, từng phần, từng lần kiểm tra, gộp lại và kiểm tra lần cuối. Tức là tốn tiền hơn.`,
    single: "Dùng một agent. Không có gì để chia, gọi cả đội chỉ thêm họp.", chain: "Dùng một agent. Phần nào cũng chờ phần trước nên không ai làm song song được.", faster: (saved) => `Dùng cả đội. Nhanh hơn ${saved} bước, và phần nào cũng được kiểm tra.`, slower: "Muốn nhanh thì dùng một agent. Cả đội mất cho chia việc và kiểm tra nhiều hơn phần tiết kiệm được.", idle: (n) => `${n} agent không có phần nào để làm. Bớt đi được.`,
    note: "Mô hình đơn giản: mỗi phần 4 bước, còn chia việc, mỗi lần kiểm tra và gộp lại là 1 bước. Việc thật sẽ khác.",
  },
};

export const lesson = (lang: Lang): Lesson => named(lang === "vi" ? VI : EN);

/** The task board as plain instructions for any tool that can start agents. */
export function toPrompt({ job, owner, tier, maker }: Plan, checked: boolean): string {
  const vi = job.lang === "vi";
  const parts = job.tasks.map((task, i) => [
    `${i + 1}. ${task.title} -> ${task.file}`,
    ...(task.brief && task.brief !== task.title ? [`   ${vi ? "Việc cần làm" : "Brief"}: ${task.brief}`] : []),
    `   ${vi ? "Xong khi" : "Done when"}: ${task.goal || (vi ? "chưa ghi" : "not given")}`,
    `   ${vi ? "Cần có trước" : "Needs first"}: ${task.needs.map((id) => job.tasks.find((other) => other.id === id)!.file).join(", ") || (vi ? "không" : "nothing")}`,
    ...(owner[task.id] ? [`   ${vi ? "Model" : "Model"}: ${modelId({ maker: maker[task.id], tier: tier[task.id] })}`] : []),
  ].join("\n")).join("\n");
  const review = vi ? "Khi một phần xong, giao cho một agent khác, không phải người làm, so với tiêu chí và nguồn. Sai thì trả lại, tối đa hai lần." : "When a part is done, have a different agent check it against its goal and sources. Send mistakes back, twice at most.";
  return vi
    ? `Yêu cầu: ${job.ask}\n\nBạn là trưởng nhóm. Giao mỗi phần dưới đây cho một agent riêng. Phần nào không cần chờ thì chạy song song. Mỗi agent chỉ nhận yêu cầu, phiếu việc của mình và các file phần đó cần.\n\n${parts}\n\nGiả định: ${job.assumed.join("; ") || "không có"}\n\n${checked ? `${review}\n` : ""}Cuối cùng gộp tất cả thành một kết quả và liệt kê những chỗ tôi phải tự kiểm tra. Không đoán: thiếu gì thì ghi là thiếu.\n`
    : `Request: ${job.ask}\n\nYou are the lead. Give each part below to its own agent. Run parts side by side unless one needs another. Each agent gets only the request, its own slip and the files it needs.\n\n${parts}\n\nAssumed: ${job.assumed.join("; ") || "nothing"}\n\n${checked ? `${review}\n` : ""}At the end, put everything together into one result and list what I have to check myself. Do not guess: say what is missing.\n`;
}
