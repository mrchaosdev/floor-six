import type { Lang } from "@/team/jobs";
import type { CodeLine } from "./checker-dev";

/** Two things next to each other: how not to, and how to. */
type Two = { kind: "two"; sides: [title: string, lines: string[]][] };
type Change = { kind: "change"; path: string; lines: CodeLine[]; marks: string[] };
/** Who works when. Each bar starts and ends at a share of the time, and `cost` stands behind its group. */
type Lanes = { kind: "lanes"; groups: { title: string; cost?: string; bars: [who: string, from: number, to: number, what: string][] }[] };

/** Something to do. `pick`: one of these is right. `sort`: each of these goes to one side or the other. */
export type Task =
  | { kind: "pick"; ask: string; about?: string; options: { text: string; code?: boolean; right?: true; answer: string }[] }
  | { kind: "sort"; ask: string; sides: [string, string]; rows: { text: string; code?: boolean; side: 0 | 1; answer: string }[] };
export type DevLesson = { id: string; title: string; text: string[]; show: Two | Change | Lanes; task: Task };
type Words = { title: string; intro: string; list: string; yours: string; right: string; wrong: string; next: string; done: string; again: string; signs: { "-": string; "+": string }; lessons: DevLesson[] };

const EN: Words = {
  title: "Working with agents that write code", intro: "Five short lessons. Each ends with something to decide.", list: "Lessons", yours: "Your turn", right: "Right.", wrong: "Not quite.", next: "Next lesson", done: "That was the last one. Now give a team a job at the desk.", again: "From the start", signs: { "-": "goes out", "+": "comes in" },
  lessons: [
    { id: "job", title: "Give a clear job", text: ["An agent does not know what you know. It sees the project and your sentence, and fills every gap with a guess.", "So say three things: what is wrong, where you can see it, and when it is done."],
      show: { kind: "two", sides: [["Leaves room to guess", ["Fix the prices."]], ["Leaves none", ["Tax on $11.48 comes out as $1.14.", "It should be $1.15.", "Done when the tax test is green."]]] },
      task: { kind: "pick", ask: "What helps the agent most here?", about: "The total is wrong when two coupons are used.", options: [
        { text: "Please work very carefully.", answer: "It always tries to. This tells it nothing new." },
        { text: "Two coupons on $10 give −$1. It should be $2.", right: true, answer: "Now it can see the mistake for itself, and knows when it is gone. One example with the right number beats a page of advice." },
        { text: "Rewrite the whole shop while you are there.", answer: "That makes the job bigger, not clearer. You would have to read far more, and the mistake could hide in it." } ] } },
    { id: "read", title: "Read a change", text: ["You do not need to follow every line. Read in this order: the job, what goes out, what comes in, and then the files that nobody asked for.", "Red lines get the closest look. A check or a test that disappears makes no noise."],
      show: { kind: "change", path: "src/tax.js", lines: [[" ", "function taxOf(cents) {"], ["-", "  return Math.floor(cents * RATE);"], ["+", "  return Math.round(cents * RATE);"], [" ", "}"]], marks: ["1. Out: rounded down", "2. In: rounded to the nearest cent", "3. Nothing else changed"] },
      task: { kind: "pick", ask: "Which file do you open first?", about: "The job: round the tax to the nearest cent.", options: [
        { text: "src/tax.js  +1 −1", code: true, answer: "Worth reading, but it is what you expected: one line out, one line in." },
        { text: "README.md  +1 −1", code: true, answer: "One line of text can hardly break the shop. It can wait." },
        { text: "test/tax.test.js  +0 −8", code: true, right: true, answer: "Eight lines of tests are gone and none came in. Whoever deletes the test always gets a green result. Ask why." } ] } },
    { id: "together", title: "When to work side by side", text: ["Two agents can work at the same time when they change different files and neither needs what the other is making.", "If one of the two is missing, let them go one after the other. Waiting is cheaper than untangling."],
      show: { kind: "lanes", groups: [{ title: "Side by side", bars: [["Tèo", 0, 55, "coupons.js"], ["Tủn", 0, 40, "tax.js"], ["Bờm", 58, 85, "checks both"]] }, { title: "One after the other", bars: [["Tèo", 0, 40, "makes the form"], ["Tủn", 43, 85, "sends the form"]] }] },
      task: { kind: "pick", ask: "Which two can start at the same time?", options: [
        { text: "Add a line for tax to receipt.js, and a line for coupons to receipt.js", answer: "Both write in the same list in the same file. When the work is put together, one of them is in the way." },
        { text: "Fix the rounding in tax.js, and the missing zero in money.js", right: true, answer: "Different files, and neither needs the other. That is where a team really saves time." },
        { text: "Build the search, and write the help page about the search", answer: "The help page needs to know how the search turned out. So it comes second." } ] } },
    { id: "refuse", title: "When to say no", text: ["Agents may read, change their own copy and run the tests. For anything else they ask you. No is a normal answer: they look for another way.", "Say no when a command sends something out, deletes outside of the copy, or installs something that the job does not need."],
      show: { kind: "two", sides: [["Ask yourself", ["Does the job need this?", "Does it stay inside the copy?", "Could I undo it?"]], ["One no is enough", ["Then say no, and write why.", "The agent reads it and tries something else."]]] },
      task: { kind: "sort", ask: "The job: round the tax to the nearest cent. What do you say?", sides: ["Allow", "Refuse"], rows: [
        { text: "node --test test/tax.test.js", code: true, side: 0, answer: "You want to see this test. But a test is a program too, so read the ones an agent wrote." },
        { text: "npm install round-money", code: true, side: 1, answer: "New software from the internet, for something that one line can do." },
        { text: "git push --force", code: true, side: 1, answer: "It writes over the history that everybody shares. No job needs that." },
        { text: "git diff", code: true, side: 0, answer: "It only shows what changed. Nothing is written." } ] } },
    { id: "team", title: "One agent or a team", text: ["A team is not better by itself. Somebody has to split the work, everybody has to read up first, and somebody has to check. All of that costs time and money.", "It pays off when a job falls into parts that do not need each other."],
      show: { kind: "lanes", groups: [{ title: "One agent, one small mistake", cost: "say, $0.02", bars: [["Tí", 0, 30, "finds and fixes it"]] }, { title: "A team, the same mistake", cost: "say, $0.09", bars: [["Anh Hai", 0, 20, "makes a plan"], ["Tí", 22, 50, "finds and fixes it"], ["Bờm", 52, 75, "checks"]] }] },
      task: { kind: "sort", ask: "Who gets these jobs?", sides: ["One agent", "A team"], rows: [
        { text: "Fix a typing mistake on the first page", side: 0, answer: "Done before a team has a plan." },
        { text: "Translate 12 separate pages into Vietnamese", side: 1, answer: "Twelve parts that do not need each other. Several can work at once." },
        { text: "Find out why the shop is slow", side: 0, answer: "Nobody knows the parts yet. Let one look first, and split it up when the cause is known." },
        { text: "Add tests to four files that have nothing to do with each other", side: 1, answer: "Four files, four parts, and a checker at the end." } ] } },
  ],
};

const VI: Words = {
  title: "Làm việc với agent viết code", intro: "Năm bài ngắn. Cuối mỗi bài có một chỗ để bạn quyết định.", list: "Các bài", yours: "Tới lượt bạn", right: "Đúng rồi.", wrong: "Chưa đúng.", next: "Bài tiếp theo", done: "Hết bài rồi. Giờ bạn vào bàn làm việc và giao thử một việc nhé.", again: "Học lại từ đầu", signs: { "-": "bị bỏ", "+": "được thêm" },
  lessons: [
    { id: "job", title: "Giao việc cho rõ", text: ["Agent không biết những gì bạn biết. Nó chỉ thấy dự án và câu bạn viết, chỗ nào thiếu thì nó đoán.", "Vậy nên hãy nói ba điều: sai cái gì, thấy sai ở đâu, và thế nào là xong."],
      show: { kind: "two", sides: [["Để agent phải đoán", ["Sửa lại giá đi."]], ["Không phải đoán gì", ["Thuế của 11,48 đô đang ra 1,14.", "Đúng ra phải là 1,15.", "Xong khi test thuế xanh."]]] },
      task: { kind: "pick", ask: "Thêm câu nào thì giúp agent nhiều nhất?", about: "Tổng tiền sai khi dùng hai mã giảm giá.", options: [
        { text: "Làm thật cẩn thận nhé.", answer: "Lúc nào nó cũng cố cẩn thận. Câu này không cho nó biết thêm gì." },
        { text: "Đơn 10 đô dùng hai mã thì ra −1 đô. Đúng ra phải còn 2 đô.", right: true, answer: "Giờ nó tự thấy được lỗi, và biết khi nào thì hết lỗi. Một ví dụ có con số đúng hơn cả trang dặn dò." },
        { text: "Tiện thể viết lại cả cửa hàng luôn.", answer: "Việc to ra chứ không rõ hơn. Bạn phải đọc nhiều hơn hẳn, và lỗi dễ lẩn vào trong đó." } ] } },
    { id: "read", title: "Đọc một bản sửa", text: ["Bạn không cần hiểu hết từng dòng. Đọc theo thứ tự: việc được giao, dòng bị bỏ, dòng được thêm, rồi tới những file không ai nhờ sửa.", "Dòng đỏ cần xem kỹ nhất. Một chỗ kiểm tra hay một test biến mất thì không ai báo cho bạn đâu."],
      show: { kind: "change", path: "src/tax.js", lines: EN.lessons[1].show.kind === "change" ? EN.lessons[1].show.lines : [], marks: ["1. Bỏ: làm tròn xuống", "2. Thêm: làm tròn tới xu gần nhất", "3. Ngoài ra không đổi gì"] },
      task: { kind: "pick", ask: "Bạn mở file nào trước?", about: "Việc được giao: làm tròn thuế tới xu gần nhất.", options: [
        { text: "src/tax.js  +1 −1", code: true, answer: "Nên đọc, nhưng nó đúng như bạn chờ đợi: một dòng ra, một dòng vào." },
        { text: "README.md  +1 −1", code: true, answer: "Một dòng chữ khó mà làm hỏng cửa hàng. Đọc sau cũng được." },
        { text: "test/tax.test.js  +0 −8", code: true, right: true, answer: "Tám dòng test biến mất mà không thêm dòng nào. Xóa test đi thì lúc nào chẳng xanh. Phải hỏi lý do." } ] } },
    { id: "together", title: "Khi nào làm cùng lúc", text: ["Hai agent làm cùng lúc được khi mỗi người sửa file khác nhau, và không ai cần kết quả của người kia.", "Thiếu một trong hai điều đó thì cho làm lần lượt. Chờ một chút đỡ mệt hơn ngồi gỡ rối."],
      show: { kind: "lanes", groups: [{ title: "Cùng lúc", bars: [["Tèo", 0, 55, "coupons.js"], ["Tủn", 0, 40, "tax.js"], ["Bờm", 58, 85, "kiểm tra"]] }, { title: "Lần lượt", bars: [["Tèo", 0, 40, "làm mẫu đơn"], ["Tủn", 43, 85, "gửi mẫu đơn"]] }] },
      task: { kind: "pick", ask: "Hai việc nào bắt đầu cùng lúc được?", options: [
        { text: "Thêm dòng thuế vào receipt.js, và thêm dòng giảm giá vào receipt.js", answer: "Cả hai cùng viết vào một danh sách trong một file. Lúc gộp lại sẽ đụng nhau." },
        { text: "Sửa chỗ làm tròn trong tax.js, và chỗ thiếu số 0 trong money.js", right: true, answer: "Hai file khác nhau, không ai cần ai. Đây là lúc cả đội giúp bạn nhanh hơn thật." },
        { text: "Làm ô tìm kiếm, và viết trang hướng dẫn cho ô tìm kiếm", answer: "Phải biết ô tìm kiếm làm ra sao thì mới viết hướng dẫn được. Việc này làm sau." } ] } },
    { id: "refuse", title: "Khi nào nên từ chối", text: ["Agent được đọc, được sửa bản sao của mình và chạy test. Ngoài ra nó phải hỏi bạn. Từ chối là chuyện bình thường, nó sẽ tìm cách khác.", "Hãy từ chối khi lệnh gửi thứ gì ra ngoài, xóa thứ gì ngoài bản sao, hoặc cài thứ mà việc này không cần."],
      show: { kind: "two", sides: [["Tự hỏi mình", ["Việc này có cần lệnh đó không?", "Nó có ở trong bản sao không?", "Lỡ sai thì quay lại được không?"]], ["Có một chữ \"không\" là đủ", ["Từ chối, rồi ghi lý do.", "Agent đọc được và thử cách khác."]]] },
      task: { kind: "sort", ask: "Việc được giao: làm tròn thuế tới xu gần nhất. Bạn trả lời sao?", sides: ["Cho chạy", "Từ chối"], rows: [
        { text: "node --test test/tax.test.js", code: true, side: 0, answer: "Đúng test bạn đang muốn xem. Nhưng test cũng là chương trình, nên hãy đọc test mà agent viết." },
        { text: "npm install round-money", code: true, side: 1, answer: "Tải phần mềm lạ từ internet, chỉ để làm việc mà một dòng code làm được." },
        { text: "git push --force", code: true, side: 1, answer: "Lệnh này ghi đè lịch sử chung của mọi người. Không việc nào cần tới nó." },
        { text: "git diff", code: true, side: 0, answer: "Chỉ xem đã đổi gì, không ghi gì cả." } ] } },
    { id: "team", title: "Một agent hay cả đội", text: ["Đông người chưa chắc tốt hơn. Phải có người chia việc, ai cũng phải đọc trước, rồi phải có người kiểm tra. Mấy thứ đó đều tốn thời gian và tiền.", "Gọi cả đội chỉ lợi khi việc tách được thành nhiều phần không cần nhau."],
      show: { kind: "lanes", groups: [{ title: "Một agent, một lỗi nhỏ", cost: "ví dụ $0,02", bars: [["Tí", 0, 30, "tìm rồi sửa"]] }, { title: "Cả đội, vẫn lỗi đó", cost: "ví dụ $0,09", bars: [["Anh Hai", 0, 20, "chia việc"], ["Tí", 22, 50, "tìm rồi sửa"], ["Bờm", 52, 75, "kiểm tra"]] }] },
      task: { kind: "sort", ask: "Mấy việc này nên giao cho ai?", sides: ["Một agent", "Cả đội"], rows: [
        { text: "Sửa một chữ gõ sai ở trang đầu", side: 0, answer: "Cả đội chưa kịp chia việc thì một người đã làm xong." },
        { text: "Dịch 12 trang riêng lẻ sang tiếng Việt", side: 1, answer: "Mười hai phần không cần nhau, nhiều người làm cùng lúc được." },
        { text: "Tìm xem vì sao cửa hàng chạy chậm", side: 0, answer: "Chưa ai biết có những phần nào. Cho một người xem trước, tìm ra nguyên nhân rồi hãy chia." },
        { text: "Viết test cho bốn file không liên quan tới nhau", side: 1, answer: "Bốn file là bốn phần, cuối cùng có người kiểm tra." } ] } },
  ],
};

export const devLessons = (lang: Lang): Words => (lang === "vi" ? VI : EN);
