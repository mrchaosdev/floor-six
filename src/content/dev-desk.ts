import type { KeyId } from "@/dev/keys";
import type { PaneId } from "@/dev/panes";
import type { Paper, Trust } from "@/dev/wire";

export type HintId = "git" | "diff" | "tests" | "trust";

/** The words of the parts that came after the first ones: git, search, papers, settings and the like. */
export const DESK_EN = {
  hints: { title: "What do these words mean?", terms: {
    git: [["Git", "Remembers every earlier version of your project, so you can always go back."], ["Commit", "One saved version, with a line about what changed."], ["Branch", "A line of versions next to the main one, to try something out."], ["Push", "Sends your commits to a site such as GitHub. Agents never do it."]],
    diff: [["Changes (diff)", "The old and the new text together. Red lines with − go out, green lines with + come in."], ["Merge", "Puts the work of several agents together."], ["Your files", "They only change once you put the result into the project."]],
    tests: [["Command", "A line that starts a program on the computer."], ["Test", "A small program that checks whether the code does what it should. Passed is good, failed means something is wrong."]],
    trust: [["Copy (worktree)", "Each agent gets the project in a folder of its own. Yours stays as it is until you accept the result."], ["Command", "A line that starts a program on the computer."], ["Push", "Sends work to a site such as GitHub."]],
  } as Record<HintId, [string, string][]> },
  panes: { names: { left: "left side", right: "right side", below: "lower part", team: "team", git: "Git", terminal: "terminal", log: "log" } as Record<PaneId, string>, grip: (name: string) => `Size of the ${name}`, usual: "usual size", how: "Pull to resize. Double click for the usual size.", reset: "Usual layout" },
  scene: {
    label: "A cornfield at night. A developer with a whip keeps an eye on the team.", quiet: "Sound off", loud: "Sound on",
    red: ["Red again?", "Did you run it?"], back: ["Sent back!", "Who approved this?"], slow: ["Hurry up!", "Done yet?", "Just standing there?"], you: ["Boss, your turn!", "Boss? Hello?"], merged: "Merged. Go to sleep.",
  },
  problems: { title: "Problems", none: "No problems found.", wait: "Nobody is here to fix it yet.", fix: "Let an agent fix it", fixAll: (n: number) => `Hand out ${n}`, fixThis: "Fix these:", levels: { error: "error", warning: "warning" } },
  git: {
    title: "Git", mine: "Changed by you", agents: "Brought in by agents", andYou: "+ you", branch: "Branch", newBranch: "New branch", make: "Make the branch", apart: (ahead: number, behind: number) => `${ahead} ahead, ${behind} behind`, again: "Look again",
    message: "What changed?", pickFirst: "Tick files first", commit: "Commit", howCommit: "Ctrl+Enter", pickAll: "Tick all", pick: (name: string) => `${name} goes into the commit`, before: "Earlier commits", clean: "Everything is committed", same: "Nothing changed here any more.", staged: "In the next commit", unstaged: "Not in the commit",
  },
  trust: {
    title: "How free is the team?", alone: "By itself", asks: "Asks you", never: "Never", neverText: "Push, or delete anything outside of its own copy",
    levels: {
      askAll: { name: "Ask it all", alone: "Reads files, edits its own copy", asks: "Before every command" },
      askSome: { name: "Ask if unsure", alone: "Reads, edits its copy, runs tests", asks: "Before any other command" },
      inFolder: { name: "Its own copy", alone: "Everything inside its own copy", asks: "To go outside, such as to the internet" },
    } as Record<Trust, { name: string; alone: string; asks: string }>,
  },
  status: { git: "To Git", problems: "To the problems", agents: "To the team", working: (n: number) => `${n} at work`, you: "To what waits for you", waiting: (n: number) => `${n} waiting for you`, money: "All jobs of today", today: "Today", board: "All jobs", side: (name: string, hidden: boolean) => `${hidden ? "Show" : "Hide"} the ${name}` },
  board: { title: "Jobs", none: "No jobs yet.", asks: "Asks you", groups: { mine: "Waiting for you", going: "Running", done: "Done", failed: "Stopped or failed" } },
  papers: { title: "Papers of the job", count: (n: number) => `${n} ${n === 1 ? "note" : "notes"}`, answers: "This version answers", older: "An older version. The files now hold a newer one." },
  search: {
    title: "Search", find: "Search in the whole project", case: "Match case", word: "Whole words", regex: "Regular expression", replaceWith: "Replace with", replace: "Replace", replaceAsk: (n: number, files: number) => `Replace ${n} in ${files} ${files === 1 ? "file" : "files"}?`, replaceText: "Files with changes you have not saved are left alone.", nothing: "(nothing)",
    replaced: (n: number) => `Changed ${n} ${n === 1 ? "file" : "files"}.`, skipped: (names: string[]) => `Left alone: ${names.join(", ")}.`, undone: (n: number) => `Put back ${n} ${n === 1 ? "file" : "files"}.`, busy: "Searching", stop: "Stop", wrong: "This expression does not work.", count: (n: number, files: number) => `${n} in ${files} ${files === 1 ? "file" : "files"}`, none: "Nothing found.", cut: "There is more. Narrow it down.", undo: "Put it back", take: (name: string) => `Replace in ${name} too`,
  },
  keys: { title: "Commands", find: "A command or a file", none: "Nothing by that name.", see: (name: string) => `See what ${name} asks`, no: (name: string) => `Say no to ${name}`, once: (name: string) => `Let ${name} run it once`, resume: "Go on with the job", pause: "Pause the job", stop: "Stop the job", job: (text: string) => `Show: ${text}`, problem: "Next problem", saveAll: (n: number) => `Save ${n} ${n === 1 ? "file" : "files"}` },
  alerts: { approval: "A plan waits for you", ready: "Ready for your project", failed: "A job failed", ask: "An agent asks to run" },
  settings: {
    title: "Settings", find: "Find a setting", none: "No setting by that name.", names: { text: "Text size", code: "Code size", tone: "Background", trust: "Freedom of the team", budget: "Limit for each job", sound: "Sound of the whip", notify: "Notifications", panes: "Sizes of the panels" }, tones: { night: "Night", black: "Black" },
    next: "For the next job", notifyWhat: "Only when something is done, failed or waits for you", noNotify: "This browser does not allow notifications. Allow them for this page first.", off: "Off", on: "On", taken: (name: string) => `${name} belongs to the browser or to typing. Choose another one.`, twice: (name: string, other: string) => `${name} is already for: ${other}.`,
    key: "Key", keys: { palette: "commands", board: "all jobs and back", problem: "next problem", mine: "what waits for you", search: "search", terminal: "terminal" } as Record<KeyId, string>, press: "Press a key", back: "Usual value", moved: "changed",
  },
  preview: {
    title: (name: string) => `${name}: preview`, of: (path: string) => `Preview of ${path}`, show: "Preview", noPicture: "Only text files can be shown here for now.", alone: "On its own: files it links to are not loaded.", web: "Website preview", address: "Port or address, such as 5173", go: "Open", reload: "Load again",
    onlyLocal: "Only addresses on this computer, such as localhost:5173.", notUs: "This is Floor Six itself. Enter the port of your own website.", demo: "The demo has no website that runs. With the app on your computer, yours shows up here.", how: "Start your website in the terminal, such as with npm run dev. Its address then shows up above. It is kept apart: no cookies, no storage and no way to Floor Six.",
  },
  open: {
    title: "Open a project", path: "Folder on this computer", go: "Open", last: "Opened before", first: "Nothing yet.", how: "In Explorer: go into the folder, press Ctrl+L, copy, and paste it here.", howMac: "In Finder: choose the folder, press Option+Command+C, and paste it here.",
    dirty: (n: number) => `${n} changed ${n === 1 ? "file is" : "files are"} not committed. Agents start from the last commit, so they do not see ${n === 1 ? "it" : "them"}. Commit first if they should.`, noGit: "This folder has no git. You can write code here, but agents need git to work on a copy. Run git init and make a first commit.",
    anyway: "Open it anyway", other: "Another folder", what: "Agents never work in your folder. Each gets a copy of its own, and your files change only when you accept the result.",
    alone: "By themselves", aloneList: ["Read files of the project", "Edit their own copy", "Run the tests"], asks: "Only when you say yes", asksList: ["Run any other command", "Install software", "Go to the internet"], never: "Never", neverList: ["Write into your folder", "Push, or rewrite git history", "Read your keys"],
    server: "Server", version: "Version", address: "Address", locked: "Agents are locked into their copy by the operating system.", unlocked: "The operating system does not lock agents in yet. The server checks every step instead.", local: "It runs on this computer and talks to nobody else.", terminal: "opens in this folder",
  },
};

type Desk = typeof DESK_EN;
/** A few more words for the parts that were there before. */
export const MORE_EN = {
  notes: { line: "Write a note on this line (c)", cancel: "Cancel", pin: "Add the note", unsent: "not sent yet", drop: "Take it back", sendAll: (n: number) => `Send ${n} ${n === 1 ? "note" : "notes"}`, on: (paper: string, name: string) => `Note on the ${paper.toLowerCase()}, for ${name}`, papers: { plan: "Plan", steps: "Steps", diff: "Changes", tests: "Tests", picture: "Picture", summary: "Summary" } as Record<Paper, string> },
  output: { bad: "Only lines with errors", everything: "All lines" },
  brief: { dropFile: (name: string) => `Leave out ${name}`, dirty: (n: number) => `Agents do not see ${n} ${n === 1 ? "file" : "files"} you have not committed.`, toGit: "Commit" },
  terminal: { which: "Choose a shell" },
  top: { change: "Open another project", keys: "Commands" },
  middle: { change: (name: string) => `${name}: not committed` },
};
export const MORE_VI: typeof MORE_EN = {
  notes: { line: "Góp ý cho dòng này (c)", cancel: "Thôi", pin: "Ghi lại", unsent: "chưa gửi", drop: "Bỏ góp ý này", sendAll: (n) => `Gửi ${n} góp ý`, on: (paper, name) => `Góp ý cho ${paper.toLowerCase()}, gửi ${name}`, papers: { plan: "Kế hoạch", steps: "Các bước", diff: "Bản sửa", tests: "Test", picture: "Ảnh", summary: "Tóm tắt" } },
  output: { bad: "Chỉ xem dòng lỗi", everything: "Xem hết" },
  brief: { dropFile: (name) => `Bỏ ${name}`, dirty: (n) => `Agent chưa thấy ${n} file bạn chưa commit.`, toGit: "Commit" },
  terminal: { which: "Chọn loại terminal" },
  top: { change: "Mở dự án khác", keys: "Bảng lệnh" },
  middle: { change: (name) => `${name}: chưa commit` },
};

export const DESK_VI: Desk = {
  hints: { title: "Mấy chữ này là gì?", terms: {
    git: [["Git", "Nhớ mọi bản cũ của dự án, nên lúc nào cũng quay lại được."], ["Commit", "Một bản đã lưu, kèm một câu nói đã sửa gì."], ["Nhánh (branch)", "Một dòng phiên bản riêng để thử, không đụng tới bản chính."], ["Push", "Gửi các commit lên trang như GitHub. Agent không bao giờ tự làm."]],
    diff: [["Bản sửa (diff)", "Chữ cũ và chữ mới đặt cùng nhau. Dòng đỏ có dấu − bị bỏ, dòng xanh có dấu + được thêm."], ["Gộp (merge)", "Ghép phần làm của nhiều agent lại với nhau."], ["File của bạn", "Chỉ đổi khi bạn đưa kết quả vào dự án."]],
    tests: [["Lệnh", "Một dòng chữ để chạy một chương trình trên máy."], ["Test", "Chương trình nhỏ kiểm tra xem code chạy đúng chưa. Đạt là đúng, hỏng là còn chỗ sai."]],
    trust: [["Bản sao (worktree)", "Mỗi agent có một bản của dự án trong thư mục riêng. Bản của bạn giữ nguyên tới khi bạn nhận kết quả."], ["Lệnh", "Một dòng chữ để chạy một chương trình trên máy."], ["Push", "Gửi phần đã làm lên trang như GitHub."]],
  } },
  panes: { names: { left: "cột trái", right: "cột phải", below: "phần dưới", team: "đội", git: "Git", terminal: "terminal", log: "nhật ký" }, grip: (name) => `Kích thước ${name}`, usual: "cỡ mặc định", how: "Kéo để đổi cỡ. Nhấp đúp để về mặc định.", reset: "Về bố cục mặc định" },
  scene: {
    label: "Ruộng ngô ban đêm. Một anh dev cầm roi canh cả đội làm việc.", quiet: "Tắt tiếng", loud: "Bật tiếng",
    red: ["Lại đỏ à?", "Chạy thử chưa đấy?"], back: ["Bị trả về kìa!", "Ai duyệt cái này?"], slow: ["Nhanh lên!", "Xong chưa?", "Đứng đó làm gì?"], you: ["Sếp ơi, tới lượt sếp!", "Sếp ơi?"], merged: "Gộp xong. Ngủ thôi.",
  },
  problems: { title: "Lỗi", none: "Chưa thấy lỗi nào.", wait: "Chưa có ai để giao sửa.", fix: "Giao cho agent sửa", fixAll: (n) => `Giao ${n} lỗi`, fixThis: "Sửa các lỗi này:", levels: { error: "lỗi", warning: "cảnh báo" } },
  git: {
    title: "Git", mine: "Bạn sửa", agents: "Agent sửa, bạn đã nhận", andYou: "+ bạn", branch: "Nhánh", newBranch: "Nhánh mới", make: "Tạo nhánh", apart: (ahead, behind) => `hơn ${ahead} commit, kém ${behind} commit`, again: "Xem lại",
    message: "Đã sửa gì?", pickFirst: "Đánh dấu file trước", commit: "Commit", howCommit: "Ctrl+Enter", pickAll: "Chọn hết", pick: (name) => `Đưa ${name} vào commit`, before: "Các commit trước", clean: "Đã commit hết", same: "Chỗ này không còn gì khác.", staged: "Sẽ vào commit", unstaged: "Chưa vào commit",
  },
  trust: {
    title: "Đội được tự làm tới đâu?", alone: "Tự làm", asks: "Phải hỏi bạn", never: "Không bao giờ", neverText: "Push, hay xóa gì ngoài bản sao của mình",
    levels: {
      askAll: { name: "Hỏi mọi thứ", alone: "Đọc file, sửa trên bản sao", asks: "Trước mọi lệnh" },
      askSome: { name: "Hỏi khi cần", alone: "Đọc file, sửa trên bản sao, chạy test", asks: "Trước mọi lệnh khác" },
      inFolder: { name: "Tự làm", alone: "Mọi thứ trong bản sao của mình", asks: "Khi cần ra ngoài, như tải từ internet" },
    },
  },
  status: { git: "Tới Git", problems: "Tới bảng lỗi", agents: "Tới đội", working: (n) => `${n} đang làm`, you: "Tới chỗ chờ bạn", waiting: (n) => `${n} việc chờ bạn`, money: "Mọi việc hôm nay", today: "Hôm nay", board: "Mọi việc", side: (name, hidden) => `${hidden ? "Hiện" : "Ẩn"} ${name}` },
  board: { title: "Các việc", none: "Chưa có việc nào.", asks: "Đang hỏi bạn", groups: { mine: "Chờ bạn", going: "Đang chạy", done: "Xong", failed: "Đã dừng hoặc hỏng" } },
  papers: { title: "Giấy tờ của việc", count: (n) => `${n} góp ý`, answers: "Bản này trả lời góp ý", older: "Bản cũ. File bây giờ đã là bản mới hơn." },
  search: {
    title: "Tìm", find: "Tìm trong cả dự án", case: "Phân biệt hoa thường", word: "Nguyên từ", regex: "Biểu thức", replaceWith: "Thay bằng", replace: "Thay", replaceAsk: (n, files) => `Thay ${n} chỗ trong ${files} file?`, replaceText: "File nào bạn đang sửa mà chưa lưu thì để yên.", nothing: "(không có gì)",
    replaced: (n) => `Đã sửa ${n} file.`, skipped: (names) => `Để yên: ${names.join(", ")}.`, undone: (n) => `Đã trả lại ${n} file.`, busy: "Đang tìm", stop: "Dừng", wrong: "Biểu thức này không dùng được.", count: (n, files) => `${n} chỗ trong ${files} file`, none: "Không thấy.", cut: "Còn nữa. Hãy tìm cụ thể hơn.", undo: "Trả lại như cũ", take: (name) => `Thay cả trong ${name}`,
  },
  keys: { title: "Bảng lệnh", find: "Tên lệnh hoặc tên file", none: "Không có gì tên như vậy.", see: (name) => `Xem ${name} hỏi gì`, no: (name) => `Từ chối ${name}`, once: (name) => `Cho ${name} chạy một lần`, resume: "Cho cả đội làm tiếp", pause: "Cho cả đội nghỉ", stop: "Dừng việc này", job: (text) => `Xem việc: ${text}`, problem: "Lỗi tiếp theo", saveAll: (n) => `Lưu ${n} file` },
  alerts: { approval: "Có kế hoạch chờ bạn duyệt", ready: "Xong, chờ bạn nhận", failed: "Có việc bị hỏng", ask: "Có agent xin chạy lệnh" },
  settings: {
    title: "Cài đặt", find: "Tìm cài đặt", none: "Không có cài đặt nào tên như vậy.", names: { text: "Cỡ chữ", code: "Cỡ chữ của code", tone: "Màu nền", trust: "Mức tự làm của đội", budget: "Mức tiền mỗi việc", sound: "Tiếng roi", notify: "Thông báo", panes: "Cỡ các ô" }, tones: { night: "Đêm", black: "Đen" },
    next: "Áp dụng từ việc sau", notifyWhat: "Chỉ khi có việc xong, hỏng hoặc chờ bạn", noNotify: "Trình duyệt đang chặn thông báo. Hãy cho phép trang này trước.", off: "Tắt", on: "Bật", taken: (name) => `${name} là phím của trình duyệt hoặc để gõ chữ. Chọn phím khác.`, twice: (name, other) => `${name} đang dùng cho: ${other}.`,
    key: "Phím", keys: { palette: "bảng lệnh", board: "xem mọi việc và quay lại", problem: "lỗi tiếp theo", mine: "chỗ đang chờ bạn", search: "tìm", terminal: "terminal" }, press: "Bấm một phím", back: "Về mặc định", moved: "đã đổi",
  },
  preview: {
    title: (name) => `${name}: xem trước`, of: (path) => `Xem trước ${path}`, show: "Xem trước", noPicture: "Hiện chỉ xem trước được file chữ.", alone: "Chỉ một mình file này, không tải file nó gọi tới.", web: "Xem trang web", address: "Cổng hoặc địa chỉ, ví dụ 5173", go: "Mở", reload: "Tải lại",
    onlyLocal: "Chỉ mở được địa chỉ trên máy này, ví dụ localhost:5173.", notUs: "Đây là chính Floor Six. Hãy nhập cổng trang web của bạn.", demo: "Bản diễn thử không có trang web nào đang chạy. Cài về máy thì trang của bạn hiện ở đây.", how: "Chạy trang web trong terminal, ví dụ npm run dev. Địa chỉ của nó sẽ hiện ở trên. Trang được tách riêng: không cookie, không lưu dữ liệu, không gọi được Floor Six.",
  },
  open: {
    title: "Mở dự án", path: "Thư mục trên máy này", go: "Mở", last: "Đã mở trước đây", first: "Chưa có dự án nào.", how: "Trong Explorer: vào thư mục, bấm Ctrl+L, chép rồi dán vào đây.", howMac: "Trong Finder: chọn thư mục, bấm Option+Command+C, rồi dán vào đây.",
    dirty: (n) => `Còn ${n} file đã đổi mà chưa commit. Agent bắt đầu từ commit cuối nên không thấy phần đó. Muốn agent thấy thì commit trước.`, noGit: "Thư mục này chưa có git. Bạn vẫn viết code được, nhưng agent cần git để làm trên bản sao. Chạy git init rồi commit lần đầu.",
    anyway: "Vẫn mở", other: "Thư mục khác", what: "Agent không làm trong thư mục của bạn. Mỗi agent có một bản sao riêng, file của bạn chỉ đổi khi bạn nhận kết quả.",
    alone: "Tự làm", aloneList: ["Đọc file trong dự án", "Sửa trên bản sao của mình", "Chạy test"], asks: "Bạn đồng ý mới làm", asksList: ["Chạy lệnh khác", "Cài phần mềm", "Ra internet"], never: "Không bao giờ", neverList: ["Ghi vào thư mục của bạn", "Push, hay sửa lịch sử git", "Đọc key của bạn"],
    server: "Máy chủ", version: "Phiên bản", address: "Địa chỉ", locked: "Hệ điều hành khóa agent trong bản sao.", unlocked: "Hệ điều hành chưa khóa agent lại. Máy chủ soát từng bước thay cho nó.", local: "Chạy ngay trên máy này, không gửi gì đi đâu.", terminal: "mở ngay trong thư mục này",
  },
};
