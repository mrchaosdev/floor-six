import type { Lang } from "@/team/jobs";
import type { PageId } from "@/content/pages";
import type { AgentState, ErrorCode, GitMark, JobState, LineKind, Role } from "@/dev/wire";
export type { HintId } from "./dev-desk";
import { DESK_EN, DESK_VI, MORE_EN, MORE_VI } from "./dev-desk";

const list = (names: string[], and: string) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${and} ${names.at(-1)}`);

const FIRST_EN = {
  top: {
    demo: "Demo", demoWhy: "A sample project in this page. No real AI, nothing is spent and nothing on your computer is touched.",
    links: [["work", "Work"], ["learn", "Learn"], ["plan", "Plan your own"], ["team", "The team"], ["connect", "Your API"], ["help", "Questions"]] as [PageId, string][],
    menu: "Pages", language: "Tiếng Việt", off: "Connection lost. Trying again.", retry: "Try now", wait: "Connecting",
    refused: "The server does not know this page.", refusedDo: "It gives out a new address each time it starts. Open the last one it printed.", toDemo: "Open the demo",
    spend: "Spent on this job", tokens: "tokens", dirty: (n: number) => `${n} changed ${n === 1 ? "file" : "files"} not committed`, noGit: "no git", noBranch: "no branch",
  },
  tabs: { team: "Team", files: "Files", code: "Code", you: "For you", terminal: "Terminal", label: "Parts of the desk" },
  tree: {
    title: "Files", file: "New file", folder: "New folder", shut: "Close all folders", filter: "Filter by name", none: "No file has that name.", empty: "This folder is empty.",
    more: "This folder has more files than fit here. Use the filter.", moreFound: "Only the first 100. Type a little more.",
    name: "Name", rename: "Rename", remove: "Delete", removeAsk: (name: string) => `Delete ${name}?`, removeText: "It goes to the bin, so you can get it back.", removeFolder: "The folder goes to the bin with everything in it. You can get it back.", removeDemo: "This is the demo: a reload brings it back.",
    badName: "A name cannot be empty or contain \\ : * ? \" < > |", clear: "Clear the filter",
    marks: { added: "new", changed: "changed", deleted: "deleted", renamed: "renamed", untracked: "not in git yet", conflict: "conflict" } as Record<GitMark, string>,
  },
  middle: {
    label: "Open files", close: (name: string) => `Close ${name}`, unsaved: "not saved", split: "Split in two", join: "Back to one", plan: "Plan", diff: "Changes", compare: (name: string) => `${name}: yours and the one on disk`,
    empty: "Open a file on the left.", closeAsk: (name: string) => `Save ${name} before closing?`, closeText: "What you typed is lost otherwise.", save: "Save", drop: "Do not save", cancel: "Cancel",
  },
  editor: {
    loading: "Opening", binary: "This is not a text file, so it cannot be shown here.", tooLarge: "Larger than 5 MB. Open it in another program.", saved: "Saved", save: "Save", saving: "Saving", again: "Try again", close: "Close",
    changed: "Someone else changed this file while you were typing.", gone: "This file is no longer on disk.", compare: "Compare", mine: "Keep mine", theirs: "Take the one on disk", back: "Write it again",
    mineAsk: "Write over the file on disk?", mineText: "The change that someone else made to it is lost.", place: (line: number, column: number) => `Line ${line}, column ${column}`, chosen: (n: number) => `${n} selected`, cursors: (n: number) => `${n} cursors`, inline: "Change here", inlineWhat: "Say what should change in the chosen lines (Ctrl+I)", hand: "Give to the team", handWhat: "Puts these lines into the box for the next job. The file is saved first.", lines: (path: string, from: number, to: number) => `In ${path}, ${from === to ? `line ${from}` : `lines ${from} to ${to}`}:`, find: "Find", label: (name: string) => `Text of ${name}. Escape and then Tab leads out of it.`,
    /** The words of the search panel. Empty: it speaks English by itself. */
    phrases: {} as Record<string, string>,
  },
  agents: {
    title: "Team", none: "The team comes in when you hand out a job.", stop: (name: string) => `Stop ${name}`, pause: (name: string) => `Let ${name} rest`, resume: (name: string) => `Let ${name} go on`, stopAsk: (name: string) => `Stop ${name}?`, stopText: "This agent does not come back in this job. What was made so far is kept.",
    pauseAll: "Pause", resumeAll: "Go on", stopAll: "Stop", stopAllAsk: "Stop the whole job?", stopAllText: "Nobody works on. Your project stays as it is.", waits: (names: string[]) => `waits for ${list(names, "and")}`, you: "you", job: "Job",
    states: { waiting: "waiting", thinking: "thinking", working: "working", asking: "asks you", paused: "resting", done: "done", stopped: "stopped", failed: "stuck" } as Record<AgentState, string>,
    roles: { lead: "leads", scout: "looks around", coder: "writes code", checker: "checks" } as Record<Role, string>, changes: (name: string) => `See what ${name} changed`,
  },
  you: {
    title: "For you", quiet: "Nothing is waiting for you.",
    planTitle: "The plan waits for you", planText: (parts: number, usd: string | null) => `${parts} ${parts === 1 ? "part" : "parts"}${usd ? `, about ${usd}` : ""}. No command runs until you approve.`, planOpen: "Read and change", approve: "Approve the plan",
    sentBack: (part: string) => `Sent back: ${part}`, trouble: (name: string) => `${name} is stuck`, retry: (seconds: number) => `Tries again in ${seconds} s`,
    ready: "Ready for your project", readyOpen: "See the changes", accept: "Put into the project", acceptBut: (n: number) => `Put in all but ${n}`, accepted: "In your project", undo: "Take it out again", commit: "Commit it",
    conflict: (path: string, names: string[]) => `${list(names, "and")} both changed ${path}`,
    states: { planning: "Making a plan", approval: "Waiting for you", working: "At work", paused: "Paused", merging: "Putting it together", ready: "Ready", accepted: "Accepted", stopped: "Stopped", failed: "Failed" } as Record<JobState, string>,
  },
  notes: { title: "Notes", to: "To", text: "What should change?", send: "Send", waiting: "No answer yet", done: "Changed", kept: "Not changed" },
  brief: {
    title: "Hand out a job", demoTitle: "Watch a team work", demo: "This is a recording: no real AI, no cost, nothing on your computer is touched.", demoGo: "Watch the team", demoAgain: "Play it again", budget: "At most", go: "Give to the team", next: "Next job", other: "Leave it, do another job", text: "What should be done? Type @ to add a file or a folder.", files: "Files", guide: (name: string) => `The team reads ${name} first`,
    recipes: { title: "Ready-made jobs", keep: "Keep as ready-made", keepWhat: "What stands in the box becomes a button here", drop: (name: string) => `Throw away ${name}`, over: "Replace what you wrote?", overWhat: "The words in the box are not kept anywhere.", yes: "Replace", no: "Cancel" },
  },
  plan: {
    title: "Plan", version: (n: number) => `version ${n}`, together: (n: number) => (n > 1 ? `${n} at the same time` : "first"), then: (n: number) => (n > 1 ? `then ${n} at the same time` : "then"), who: "Who", name: "Part", brief: "What to do", files: "Files it will touch", done: "Done when", estimate: "about", after: "After", remove: (name: string) => `Leave out ${name}`,
    changed: "You changed the plan.", back: "Undo my changes", none: "The plan shows up here once you hand out a job.", noFiles: "none", newer: "There is a newer plan. Read it before you approve.", nothing: "A plan needs at least one part.",
  },
  allow: {
    title: (name: string) => `${name} wants to run a command`, where: "In", why: (name: string) => `${name} says`, risk: "What it does", no: "No", once: "Once", job: "Whole job", always: "From now on in this project:", run: "always run it", never: "never run it", alwaysWhat: "Also with more words behind it. You can change it in the settings.", key: "Enter does not allow anything. Press the space bar or click.",
    hidden: "This command has hidden characters. They are shown as codes.",
  },
  diff: {
    title: "Changes", all: "Everyone", whose: "Made by", files: (n: number) => `${n} ${n === 1 ? "file" : "files"}`, side: "Side by side", one: "One column", next: "Next change (n)", before: "Previous change (p)", none: "No changes yet.", binary: "Not a text file.", open: "Open the file",
    take: (name: string) => `Take ${name} along`, accept: (n: number) => `Put ${n} ${n === 1 ? "file" : "files"} into the project`, lines: (path: string) => `Changes in ${path}. n and p go from change to change.`, kinds: { same: "", add: "added", del: "removed" } as Record<LineKind, string>, disk: "On disk", mine: "Yours", part: (from: number, to: number) => (from === to ? `Line ${from}` : `Lines ${from} to ${to}`),
  },
  terminal: { title: "Terminal", add: "New terminal", close: (name: string) => `Close ${name}`, label: "Terminal", demo: "Try: npm test, ls, cat README.md, git status", ended: "This terminal has ended.", none: "No terminal is open.", copied: "Copied" },
  output: { title: "Commands and tests", none: "What the agents run shows up here.", states: { running: "running", passed: "passed", failed: "failed", stopped: "stopped" }, test: "test" },
  log: {
    title: "Log", none: "Every step of the team shows up here.", tools: { read: "reads", search: "searches", edit: "changes", run: "runs", look: "looks at", outside: "uses", say: "says" } as Record<string, string>, plan: "The plan is there", approve: "Waits for you", files: (n: number) => `hands in ${n} ${n === 1 ? "file" : "files"}`, asks: "asks to run", yes: (name: string) => `You let ${name} run it`, no: (name: string) => `You said no to ${name}`,
    passed: (part: string) => `${part}: good`, back: (part: string) => `${part}: sent back`, merging: (part: string) => `Merges ${part}`, merged: (part: string) => `${part} is in`, conflict: (part: string) => `${part} does not fit`, checkpoint: "Checkpoint", note: "Your note", answer: "Answer", summary: "Summary",
  },
  yes: "OK", dismiss: "Close",
  noFile: (name: string) => `No file called ${name} was found in this project.`,
  /** What happened, and what to do about it. */
  errors: {
    badRequest: ["The server did not understand this.", "Reload the page. If it stays, the page and the server have different versions."],
    noToken: ["This page has no key to the server.", "Open the address that the server printed when it started."],
    badToken: ["The server was started again.", "Open the new address it printed."],
    foreignHost: ["The server only listens to this computer.", "Open it as 127.0.0.1, with the address it printed."],
    foreignOrigin: ["The server does not talk to other websites.", "Open the address that the server printed."],
    notFound: ["It is not there any more.", "It may have been moved or deleted. Look in the file tree."],
    outside: ["That is outside of the project.", "Choose a place inside the project folder."],
    notText: ["This is not a text file.", "Open it in the program it belongs to."],
    tooLarge: ["This file is too large.", "Open it in another program. Up to 5 MB works here."],
    changed: ["Something changed in the meantime.", "Look at the new version and try again."],
    exists: ["That name is taken.", "Choose another name."],
    noGit: ["This folder has no git.", "Set it up first. None of your files change."],
    gitRefused: ["Git refused.", "Its answer is below. Often a commit has to come first."],
    notNow: ["That cannot be done right now.", "It may be done already. Look at how the job stands."],
    badKey: ["No AI could be asked.", "Look under AI in the settings: is one connected, and is its key still right?"],
    offline: ["No connection.", "Check that the server is still running. It goes on by itself once it is back."],
    budget: ["A limit on the money is reached.", "Raise the one of the job, or the one for 24 hours in the settings. Or make the job smaller."],
    notAllowed: ["That is not allowed here.", "Nobody can allow this from the page. Do it yourself in the terminal if you are sure."],
    internal: ["Something broke in the server.", "Try again. If it stays, start the server again."],
  } as Record<ErrorCode, [string, string]>,
  /** Why the work of an agent ended, by the words of the server. The code alone would blame the server. */
  ends: {
    "It did the same thing over and over, so it was stopped.": ["It went round in circles, so it was stopped to save money.", "Say more exactly what you want, or name the file, and hand it out again."],
    "It took too many steps without getting done.": ["It took too many steps, so it was stopped to save money.", "Make the job smaller and hand it out again."],
    "It ended without handing in anything.": ["The model talked, but did not do the job.", "It may not be good at using tools. Press Try it next to it in the settings, or choose another model."],
    "The model did not want to do this.": ["The model did not want to do this.", "Say it in other words, or choose another model."],
    "No model is connected yet. Connect one in the settings.": ["No AI is connected yet.", "Connect one in the settings."],
    "The maker of this model is not connected. Connect it again in the settings.": ["The AI of this agent is not connected any more.", "Connect it again in the settings, or choose another model for the agent."],
    "Nobody knows the price of this model, so the limit cannot be kept. Write its price in the settings, 0 when it is free, or take the limit away.": ["Nobody knows what this model costs, so the money limit cannot be kept.", "Write its price in the settings, 0 when it is free. Or take the limit away."],
    "The maker did not answer in time.": ["The AI took too long to answer.", "Wait a little, then hand the job out again."],
    "The maker did not answer.": ["The AI could not be reached.", "Check your internet, then hand the job out again."],
    "The maker is too busy at the moment.": ["The AI is too busy, or your key used up its calls for now.", "It waits as long as the AI asks for. A free key allows only a few calls a minute."],
    "The key may not use this model.": ["Your key may not use this model.", "Free keys often get only the small models. Choose another one in the settings."],
    "The account at the maker has no credit.": ["There is no money left in your account at the AI.", "Add some on the website of the maker, or choose another model."],
    "The limit that was set at the maker is reached.": ["The limit that you set at the AI is reached.", "Raise it on the website of the maker, or choose another model."],
    "The agent finished without an answer.": ["It stopped without an answer.", "Hand the job out again."],
    "No part of the job was finished.": ["No part was finished, so there is nothing to look at.", "Your files are as they were. See above why it stopped."],
    "The project could not be fetched.": ["The code could not be fetched.", "Check the address. A private project needs the sign-in of git on this computer."],
    "A folder with this name is there already.": ["There is a folder with this name already.", "Open that one, or choose another place below."],
    "There is a name or a key in the address.": ["There is a name or a key in this address.", "Take the part before the @ out. Git would write it into the project."],
  } as Record<string, [string, string]>,
};

/** Both halves of the words in one. */
const both = <A extends object, B extends object, C extends object>(first: A, rest: B, more: C) => ({ ...first, ...rest, ...Object.fromEntries(Object.entries(more).map(([name, words]) => [name, { ...(first as Record<string, object>)[name], ...(words as object) }])) }) as unknown as A & B & C;
const EN = both(FIRST_EN, DESK_EN, MORE_EN);
export type DevWords = typeof EN;

const FIRST_VI: typeof FIRST_EN = {
  top: {
    demo: "Diễn thử", demoWhy: "Dự án mẫu nằm ngay trong trang này. Không có AI thật, không tốn tiền, không đụng tới máy bạn.",
    links: [["work", "Làm việc"], ["learn", "Học thử"], ["plan", "Tự chia việc"], ["team", "Cả đội"], ["connect", "Nối API"], ["help", "Hỏi đáp"]],
    menu: "Các trang", language: "English", off: "Mất kết nối, đang thử lại.", retry: "Thử ngay", wait: "Đang kết nối",
    refused: "Máy chủ không nhận ra trang này.", refusedDo: "Mỗi lần chạy nó cho một địa chỉ mới. Hãy mở địa chỉ nó in ra gần nhất.", toDemo: "Mở bản diễn thử",
    spend: "Đã tốn cho việc này", tokens: "token", dirty: (n) => `${n} file đã đổi, chưa commit`, noGit: "chưa có git", noBranch: "không ở nhánh nào",
  },
  tabs: { team: "Đội", files: "File", code: "Code", you: "Chờ bạn", terminal: "Terminal", label: "Các phần của bàn làm việc" },
  tree: {
    title: "File", file: "File mới", folder: "Thư mục mới", shut: "Đóng hết thư mục", filter: "Lọc theo tên", none: "Không có file nào tên như vậy.", empty: "Thư mục trống.",
    more: "Thư mục này nhiều file quá, không hiện hết được. Hãy lọc theo tên.", moreFound: "Mới hiện 100 file đầu. Gõ thêm vài chữ nữa.",
    name: "Tên", rename: "Đổi tên", remove: "Xóa", removeAsk: (name) => `Xóa ${name}?`, removeText: "File vào thùng rác, vẫn lấy lại được.", removeFolder: "Thư mục và mọi thứ bên trong vào thùng rác, vẫn lấy lại được.", removeDemo: "Đây là bản diễn thử: tải lại trang là có lại.",
    badName: "Tên không được trống hoặc có \\ : * ? \" < > |", clear: "Bỏ lọc",
    marks: { added: "mới", changed: "đã đổi", deleted: "đã xóa", renamed: "đổi tên", untracked: "chưa vào git", conflict: "đụng nhau" },
  },
  middle: {
    label: "File đang mở", close: (name) => `Đóng ${name}`, unsaved: "chưa lưu", split: "Chia đôi", join: "Gộp lại một", plan: "Kế hoạch", diff: "Bản sửa", compare: (name) => `${name}: của bạn và trên đĩa`,
    empty: "Mở một file ở cây thư mục.", closeAsk: (name) => `Lưu ${name} trước khi đóng?`, closeText: "Không lưu thì mất phần vừa gõ.", save: "Lưu", drop: "Không lưu", cancel: "Thôi",
  },
  editor: {
    loading: "Đang mở", binary: "Không phải file chữ nên không hiện ở đây được.", tooLarge: "File lớn hơn 5 MB. Hãy mở bằng chương trình khác.", saved: "Đã lưu", save: "Lưu", saving: "Đang lưu", again: "Thử lại", close: "Đóng",
    changed: "File này vừa bị đổi ở nơi khác trong lúc bạn đang gõ.", gone: "File này không còn trên đĩa.", compare: "So sánh", mine: "Giữ bản của tôi", theirs: "Lấy bản trên đĩa", back: "Ghi lại file",
    mineAsk: "Ghi đè lên file trên đĩa?", mineText: "Phần người khác vừa sửa trong file sẽ mất.", place: (line, column) => `Dòng ${line}, cột ${column}`, chosen: (n) => `chọn ${n} ký tự`, cursors: (n) => `${n} con trỏ`, inline: "Sửa ngay", inlineWhat: "Nói cần đổi gì ở các dòng đang chọn (Ctrl+I)", hand: "Giao cho đội", handWhat: "Đưa các dòng này vào khung giao việc. File được lưu trước.", lines: (path, from, to) => `Trong ${path}, ${from === to ? `dòng ${from}` : `dòng ${from} tới ${to}`}:`, find: "Tìm", label: (name) => `Nội dung ${name}. Bấm Escape rồi Tab để ra ngoài.`,
    phrases: {
      Find: "Tìm", Replace: "Thay bằng", next: "tiếp", previous: "trước", all: "tất cả", "match case": "phân biệt hoa thường", regexp: "biểu thức", "by word": "nguyên từ", replace: "thay", "replace all": "thay hết", close: "đóng", "Go to line": "Tới dòng", go: "đi",
      "current match": "chỗ đang chọn", "on line": "ở dòng", "replaced match on line $": "đã thay ở dòng $", "replaced $ matches": "đã thay $ chỗ", "Fold line": "Thu gọn", "Unfold line": "Mở ra", "folded code": "đoạn đã thu gọn", unfold: "mở ra", to: "tới", "Folded lines": "Đã thu gọn dòng", "Unfolded lines": "Đã mở dòng", "Selection deleted": "Đã xóa phần chọn", "Control character": "Ký tự điều khiển",
    },
  },
  agents: {
    title: "Đội", none: "Giao việc thì cả đội vào làm.", stop: (name) => `Dừng ${name}`, pause: (name) => `Cho ${name} nghỉ`, resume: (name) => `Cho ${name} làm tiếp`, stopAsk: (name) => `Dừng ${name}?`, stopText: "Agent này không quay lại trong việc này nữa. Phần đã làm vẫn giữ.",
    pauseAll: "Tạm nghỉ", resumeAll: "Làm tiếp", stopAll: "Dừng", stopAllAsk: "Dừng cả việc này?", stopAllText: "Không ai làm tiếp nữa. Dự án của bạn vẫn như cũ.", waits: (names) => `chờ ${list(names, "và")}`, you: "bạn", job: "Việc",
    states: { waiting: "đang chờ", thinking: "đang nghĩ", working: "đang làm", asking: "hỏi bạn", paused: "đang nghỉ", done: "xong", stopped: "đã dừng", failed: "bị kẹt" },
    roles: { lead: "trưởng nhóm", scout: "tìm hiểu", coder: "viết code", checker: "kiểm tra" }, changes: (name) => `Xem ${name} sửa gì`,
  },
  you: {
    title: "Chờ bạn", quiet: "Không có gì chờ bạn.",
    planTitle: "Kế hoạch chờ bạn duyệt", planText: (parts, usd) => `${parts} phần${usd ? `, khoảng ${usd}` : ""}. Bạn chưa duyệt thì chưa lệnh nào chạy.`, planOpen: "Đọc và sửa", approve: "Duyệt kế hoạch",
    sentBack: (part) => `Bị trả lại: ${part}`, trouble: (name) => `${name} bị kẹt`, retry: (seconds) => `Thử lại sau ${seconds} giây`,
    ready: "Xong, chờ bạn nhận", readyOpen: "Xem bản sửa", accept: "Đưa vào dự án", acceptBut: (n) => `Đưa vào, trừ ${n} file`, accepted: "Đã vào dự án", undo: "Lấy ra lại", commit: "Commit",
    conflict: (path, names) => `${list(names, "và")} cùng sửa ${path}`,
    states: { planning: "Đang chia việc", approval: "Chờ bạn duyệt", working: "Đang làm", paused: "Đang nghỉ", merging: "Đang gộp", ready: "Xong", accepted: "Đã nhận", stopped: "Đã dừng", failed: "Hỏng" },
  },
  notes: { title: "Góp ý", to: "Gửi", text: "Cần sửa gì?", send: "Gửi", waiting: "Chưa trả lời", done: "Đã sửa", kept: "Không sửa" },
  brief: {
    title: "Giao việc", demoTitle: "Xem một đội làm việc", demo: "Đây là bản ghi sẵn: không có AI thật, không tốn tiền, không đụng tới máy bạn.", demoGo: "Xem đội làm", demoAgain: "Xem lại từ đầu", budget: "Tối đa", go: "Giao cho đội", next: "Việc tiếp theo", other: "Để đó, giao việc khác", text: "Cần làm gì? Gõ @ để thêm file hoặc thư mục.", files: "File", guide: (name) => `Đội đọc ${name} trước khi làm`,
    recipes: { title: "Mẫu việc", keep: "Lưu thành mẫu", keepWhat: "Chữ trong khung thành một nút ở đây", drop: (name) => `Bỏ mẫu ${name}`, over: "Thay chữ bạn đã viết?", overWhat: "Chữ đang có trong khung không được lưu ở đâu cả.", yes: "Thay", no: "Thôi" },
  },
  plan: {
    title: "Kế hoạch", version: (n) => `bản ${n}`, together: (n) => (n > 1 ? `${n} phần làm cùng lúc` : "làm trước"), then: (n) => (n > 1 ? `rồi ${n} phần cùng lúc` : "rồi tới"), who: "Ai làm", name: "Phần", brief: "Làm gì", files: "File sẽ đụng", done: "Xong khi", estimate: "khoảng", after: "Sau", remove: (name) => `Bỏ phần ${name}`,
    changed: "Bạn đã sửa kế hoạch.", back: "Bỏ phần tôi sửa", none: "Giao việc thì kế hoạch hiện ở đây.", noFiles: "không có", newer: "Có kế hoạch mới hơn. Đọc lại rồi hãy duyệt.", nothing: "Kế hoạch cần ít nhất một phần.",
  },
  allow: {
    title: (name) => `${name} muốn chạy một lệnh`, where: "Ở", why: (name) => `${name} nói`, risk: "Lệnh này", no: "Không", once: "Một lần", job: "Cả việc", always: "Từ nay trong dự án này:", run: "cứ chạy", never: "cấm hẳn", alwaysWhat: "Tính cả khi có thêm chữ phía sau. Đổi lại được trong Cài đặt.", key: "Phím Enter không cho phép gì cả. Hãy bấm phím cách hoặc nhấp chuột.",
    hidden: "Lệnh có ký tự ẩn. Chúng được hiện ra dưới dạng mã.",
  },
  diff: {
    title: "Bản sửa", all: "Cả đội", whose: "Của", files: (n) => `${n} file`, side: "Cạnh nhau", one: "Một cột", next: "Chỗ sửa sau (n)", before: "Chỗ sửa trước (p)", none: "Chưa sửa gì.", binary: "Không phải file chữ.", open: "Mở file",
    take: (name) => `Nhận cả ${name}`, accept: (n) => `Đưa ${n} file vào dự án`, lines: (path) => `Bản sửa của ${path}. Phím n và p để nhảy qua từng chỗ sửa.`, kinds: { same: "", add: "thêm", del: "bỏ" }, disk: "Trên đĩa", mine: "Của bạn", part: (from, to) => (from === to ? `Dòng ${from}` : `Dòng ${from} tới ${to}`),
  },
  terminal: { title: "Terminal", add: "Thêm terminal", close: (name) => `Đóng ${name}`, label: "Terminal", demo: "Thử: npm test, ls, cat README.md, git status", ended: "Terminal này đã đóng.", none: "Chưa mở terminal nào.", copied: "Đã chép" },
  output: { title: "Lệnh và test", none: "Agent chạy lệnh gì sẽ hiện ở đây.", states: { running: "đang chạy", passed: "đạt", failed: "hỏng", stopped: "đã dừng" }, test: "test" },
  log: {
    title: "Nhật ký", none: "Từng bước của cả đội hiện ở đây.", tools: { read: "đọc", search: "tìm", edit: "sửa", run: "chạy", look: "xem trang", outside: "dùng", say: "nói" }, plan: "Có kế hoạch", approve: "Chờ bạn duyệt", files: (n) => `nộp ${n} file`, asks: "xin chạy", yes: (name) => `Bạn cho ${name} chạy`, no: (name) => `Bạn từ chối ${name}`,
    passed: (part) => `${part}: đạt`, back: (part) => `${part}: trả lại`, merging: (part) => `Gộp ${part}`, merged: (part) => `Đã gộp ${part}`, conflict: (part) => `${part} bị đụng nhau`, checkpoint: "Mốc", note: "Bạn góp ý", answer: "Trả lời", summary: "Tóm tắt",
  },
  yes: "OK", dismiss: "Đóng",
  noFile: (name) => `Không thấy file nào tên ${name} trong dự án.`,
  errors: {
    badRequest: ["Máy chủ không hiểu yêu cầu này.", "Tải lại trang. Vẫn vậy thì trang và máy chủ đang khác phiên bản."],
    noToken: ["Trang này chưa có mã để vào máy chủ.", "Mở địa chỉ mà máy chủ in ra lúc khởi động."],
    badToken: ["Máy chủ đã chạy lại từ đầu.", "Mở địa chỉ mới mà nó in ra."],
    foreignHost: ["Máy chủ chỉ nghe máy này.", "Mở bằng 127.0.0.1, đúng địa chỉ nó in ra."],
    foreignOrigin: ["Máy chủ không nói chuyện với trang web khác.", "Mở địa chỉ mà máy chủ in ra."],
    notFound: ["Thứ này không còn ở đó.", "Có thể đã bị dời hoặc xóa. Tìm lại trong cây thư mục."],
    outside: ["Chỗ đó nằm ngoài dự án.", "Chọn một chỗ bên trong thư mục dự án."],
    notText: ["Đây không phải file chữ.", "Mở bằng chương trình dành cho nó."],
    tooLarge: ["File này lớn quá.", "Mở bằng chương trình khác. Ở đây chỉ mở được tới 5 MB."],
    changed: ["Có thứ vừa đổi trong lúc đó.", "Xem lại bản mới rồi làm lại."],
    exists: ["Tên này có rồi.", "Chọn tên khác."],
    noGit: ["Thư mục này chưa có git.", "Khai git trước đã. File của bạn không đổi gì."],
    gitRefused: ["Git không chịu làm.", "Lý do ở bên dưới. Thường là cần commit trước."],
    notNow: ["Lúc này chưa làm được.", "Có thể đã xong rồi. Xem lại việc đang tới đâu."],
    badKey: ["Chưa hỏi được AI.", "Xem mục AI trong Cài đặt: đã nối chưa, key còn đúng không."],
    offline: ["Mất kết nối.", "Xem máy chủ còn chạy không. Có lại là tự làm tiếp."],
    budget: ["Đã chạm mức tiền.", "Tăng mức của việc, hoặc mức 24 giờ trong Cài đặt. Hay chia việc nhỏ hơn."],
    notAllowed: ["Việc này không được phép.", "Không cho phép từ trang này được. Nếu chắc chắn, tự làm trong terminal."],
    internal: ["Máy chủ gặp lỗi.", "Thử lại. Vẫn vậy thì mở lại máy chủ."],
  },
  ends: {
    "It did the same thing over and over, so it was stopped.": ["Nó cứ làm đi làm lại một việc, nên đã dừng để khỏi tốn tiền.", "Nói rõ hơn bạn muốn gì, hoặc chỉ ra file, rồi giao lại."],
    "It took too many steps without getting done.": ["Nó làm quá nhiều bước mà chưa xong, nên đã dừng để khỏi tốn tiền.", "Chia việc nhỏ hơn rồi giao lại."],
    "It ended without handing in anything.": ["Model chỉ nói chuyện mà không làm việc.", "Có thể nó không giỏi dùng công cụ. Bấm Thử cạnh tên nó trong Cài đặt, hoặc chọn model khác."],
    "The model did not want to do this.": ["Model từ chối làm việc này.", "Nói cách khác, hoặc chọn model khác."],
    "No model is connected yet. Connect one in the settings.": ["Chưa nối AI nào.", "Nối trong Cài đặt trước đã."],
    "The maker of this model is not connected. Connect it again in the settings.": ["AI của agent này không còn được nối.", "Nối lại trong Cài đặt, hoặc chọn model khác cho agent."],
    "Nobody knows the price of this model, so the limit cannot be kept. Write its price in the settings, 0 when it is free, or take the limit away.": ["Chưa biết giá model này nên không giữ được mức tiền.", "Ghi giá trong Cài đặt, miễn phí thì ghi 0. Hoặc bỏ mức tiền đi."],
    "The maker did not answer in time.": ["AI trả lời lâu quá.", "Chờ một chút rồi giao lại."],
    "The maker did not answer.": ["Không gọi được AI.", "Xem lại mạng rồi giao lại."],
    "The maker is too busy at the moment.": ["AI đang quá tải, hoặc key của bạn hết lượt gọi lúc này.", "Chờ đúng lúc AI cho gọi lại. Key miễn phí chỉ được gọi ít lần mỗi phút."],
    "The key may not use this model.": ["Key của bạn không được dùng model này.", "Key miễn phí thường chỉ dùng được model nhỏ. Chọn model khác trong Cài đặt."],
    "The account at the maker has no credit.": ["Tài khoản bên hãng AI đã hết tiền.", "Nạp thêm ở trang của hãng, hoặc chọn model khác."],
    "The limit that was set at the maker is reached.": ["Đã chạm mức tiền bạn đặt bên hãng AI.", "Tăng mức ở trang của hãng, hoặc chọn model khác."],
    "The agent finished without an answer.": ["Nó dừng mà không trả lời.", "Giao lại việc này."],
    "No part of the job was finished.": ["Chưa phần nào xong nên không có gì để xem.", "File của bạn vẫn như cũ. Xem lý do dừng ở trên."],
    "The project could not be fetched.": ["Không tải được code về.", "Xem lại địa chỉ. Dự án riêng tư thì git trên máy này phải đăng nhập rồi."],
    "A folder with this name is there already.": ["Ở đó đã có thư mục tên này.", "Mở thư mục đó, hoặc chọn chỗ khác ở dưới."],
    "There is a name or a key in the address.": ["Địa chỉ này có kèm tên hoặc key.", "Bỏ phần trước dấu @ đi, không thì git sẽ ghi nó vào dự án."],
  },
};

const VI: DevWords = both(FIRST_VI, DESK_VI, MORE_VI);

export const devWords = (lang: Lang): DevWords => (lang === "vi" ? VI : EN);

const KEPT = "floor-six-dev-lang";
/** The language of the developer mode. The browser decides until the person does. */
export function firstDevLang(): Lang {
  try { const kept = localStorage.getItem(KEPT); if (kept === "vi" || kept === "en") return kept; } catch { /* private window */ }
  return /^vi\b/i.test(navigator.language ?? "") ? "vi" : "en";
}
export function keepDevLang(lang: Lang) { try { localStorage.setItem(KEPT, lang); } catch { /* private window */ } }
