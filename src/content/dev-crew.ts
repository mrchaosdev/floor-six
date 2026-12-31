import type { Skill } from "@/dev/wire";
import type { Lang } from "@/team/jobs";

/** Skills to begin with. Nobody has measured yet whether they help, and the page says so. */
const START: Record<Lang, [id: string, name: string, about: string, text: string][]> = {
  en: [
    ["cause", "Fix the cause", "For repairs.", "Before you change anything, find out why it goes wrong and say it in one sentence.\nRepair that place. A limit, a default or a caught error that only hides the wrong result is not a repair.\nThen look whether the same mistake is made anywhere else, and name those places."],
    ["small", "Small cuts", "When too much gets changed.", "Change the fewest lines that do the job.\nDo not rename, move, reformat or tidy what is not part of it. When something else should be done too, say so at the end instead of doing it."],
    ["test-first", "Test first", "For anything that can be counted.", "Write a test that shows the mistake before you repair it, and run it to see it fail for the right reason.\nThen repair, and run it again. Do not change the test after that."],
    ["edge", "Hard cases", "For checking.", "Try these before you are satisfied: nothing, one, very many, the same thing twice, zero, less than zero, a broken number, letters with accents.\nName each case you tried and what came out."],
    ["names", "Clear names", "When code is hard to read.", "A name says what a thing is or does, in whole words that are used in this project already.\nNo short forms that have to be guessed, and no two names for one thing."],
    ["notes", "For the next one", "For code that somebody else takes over.", "Leave a comment only where the reason cannot be seen in the code, and write the reason, not what the line does.\nWhen how to use something changed, change the README too."],
  ],
  vi: [
    ["cause", "Sửa tận gốc", "Hợp khi sửa lỗi.", "Trước khi sửa, tìm ra vì sao sai và nói trong một câu.\nSửa đúng chỗ đó. Chặn số, đặt giá trị mặc định hay nuốt lỗi chỉ để che kết quả sai thì không tính là sửa.\nSau đó xem chỗ khác có mắc cùng lỗi không, và nêu tên những chỗ đó."],
    ["small", "Sửa ít thôi", "Hợp khi agent hay sửa lan man.", "Sửa ít dòng nhất mà vẫn xong việc.\nKhông đổi tên, dời chỗ, định dạng lại hay dọn dẹp thứ không thuộc phần này. Thấy việc khác nên làm thì ghi ở cuối, đừng tự làm."],
    ["test-first", "Test trước", "Hợp với thứ tính ra số được.", "Viết test cho thấy lỗi trước khi sửa, chạy để thấy nó đỏ đúng vì lỗi đó.\nRồi mới sửa và chạy lại. Sau đó không sửa test nữa."],
    ["edge", "Soi ca khó", "Hợp với người kiểm tra.", "Thử những ca này rồi mới cho qua: không có gì, một cái, rất nhiều, trùng nhau, số 0, số âm, số lẻ, chữ có dấu.\nGhi từng ca đã thử và kết quả ra sao."],
    ["names", "Tên dễ hiểu", "Hợp khi code khó đọc.", "Tên nói rõ thứ đó là gì hoặc làm gì, dùng từ đầy đủ đã có trong dự án.\nKhông viết tắt kiểu phải đoán, không đặt hai tên cho một thứ."],
    ["notes", "Dặn người sau", "Hợp với code sẽ giao cho người khác.", "Chỉ ghi chú ở chỗ nhìn code không hiểu vì sao, và ghi lý do, không ghi dòng đó làm gì.\nCách dùng thay đổi thì sửa cả README."],
  ],
};
export const starters = (lang: Lang): Skill[] => START[lang].map(([id, name, about, text]) => ({ id, name, about, text, from: "own" }));

/** Names for whoever comes in new. */
export const NEW_NAMES = ["Mít", "Sửu", "Na", "Cu Tèo", "Bắp", "Mận", "Khoai"];

export const CREW_EN = {
  shed: "Tool shed", shedWhat: "Skills. Drag one onto somebody", drag: "Drag it onto somebody, or press to read it", newSkill: "Write a skill", hire: "Hire", hireWhat: "One more who writes code. No more than three work at once.", full: "Six who write code are enough",
  carries: "Skills", none: "Nothing in hand. Works just as well.", tokens: (n: number) => `about ${n} tokens with every question`, model: "Model", rate: (input: string, output: string) => `$${input} in, $${output} out for a million tokens`, name: "Name", told: "Read what they are told", toldTitle: (name: string) => `What ${name} is told first`,
  team: (n: number) => `Your team: ${n}`, leaving: "goes home after this", fireLater: "They finish what they are doing, and then they go. Their skills stay in the shed.", fire: "Send home", fireAsk: (name: string) => `Send ${name} home?`, fireText: "Their skills stay in the shed.", busy: "Has a part in the plan that waits for you", last: "Somebody has to write code",
  later: "The job that is going on keeps its old team. This counts from the next one.", demo: "A recording: another model or skill does not change what comes out here.",
  untried: "Not measured yet whether it helps.", home: "From your own ~/.claude/skills. It is only read here.", gone: "This skill is gone", copy: "Make a copy to change", text: "What it says", about: "When it helps", save: "Save", remove: "Throw away", removeAsk: (name: string) => `Throw “${name}” away?`, removeText: "Whoever carries it loses it.", close: "Close", start: "New skill",
  clothes: "Clothes", hat: "On the head", shirt: "Shirt",
  hats: { none: "Nothing on the head", leaf: "Leaf hat", scarf: "Checkered scarf", helmet: "Sun helmet", wool: "Woollen hat", phones: "Headphones", crown: "Crown", flower: "Flower" },
  shirts: { usual: "Their own shirt", brown: "Brown farm shirt", black: "Black shirt", white: "White shirt", sailor: "Striped shirt", check: "Checked shirt", star: "Red shirt with a star" },
  idle: "nothing to do", red: "a test fails", noPart: "no part in this job", hired: ["Here I am!", "Where is my row?"], got: ["Nice tool!", "Give it here!"], lost: "My hands are empty", models: { haiku: "Feeling light", sonnet: "Just right", opus: "My head grew!", fable: "I see everything" } as Record<string, string>, bored: ["Anyone awake?", "Is there coffee?", "It works, do not touch it", "I had a dream about semicolons"], buffalo: "Whose buffalo is that?", party: "It is merged!",
};
export const CREW_VI: typeof CREW_EN = {
  shed: "Kho đồ", shedWhat: "Kỹ năng. Kéo thả vào ai thì người đó dùng", drag: "Kéo thả vào một agent, hoặc bấm để đọc", newSkill: "Viết skill mới", hire: "Thuê thêm", hireWhat: "Thêm một người viết code. Cùng lúc tối đa ba người làm.", full: "Sáu người viết code là đủ rồi",
  carries: "Skill", none: "Tay không, vẫn làm bình thường.", tokens: (n) => `khoảng ${n} token mỗi lượt hỏi`, model: "Model", rate: (input, output) => `$${input} đọc, $${output} viết cho một triệu token`, name: "Tên", told: "Xem lời dặn", toldTitle: (name) => `Lời dặn đầu tiên cho ${name}`,
  team: (n) => `Đội của bạn: ${n} người`, leaving: "làm nốt rồi về quê", fireLater: "Người này làm nốt việc đang dở rồi mới về. Skill vẫn nằm trong kho.", fire: "Đuổi về quê", fireAsk: (name) => `Đuổi ${name} về quê?`, fireText: "Skill của người này vẫn nằm trong kho.", busy: "Đang có phần trong kế hoạch chờ bạn duyệt", last: "Phải còn một người viết code",
  later: "Việc đang chạy giữ đội cũ. Đổi ở đây tính từ việc sau.", demo: "Bản diễn thử: đổi model hay skill không làm kết quả ở đây khác đi.",
  untried: "Chưa đo xem có ích thật không.", home: "Lấy từ ~/.claude/skills của bạn. Ở đây chỉ đọc.", gone: "Skill này không còn nữa", copy: "Chép một bản để sửa", text: "Nội dung", about: "Hợp khi nào", save: "Lưu", remove: "Vứt đi", removeAsk: (name) => `Vứt “${name}”?`, removeText: "Ai đang cầm cũng sẽ mất.", close: "Đóng", start: "Skill mới",
  clothes: "Quần áo", hat: "Đội gì", shirt: "Mặc áo gì",
  hats: { none: "Đầu trần", leaf: "Nón lá", scarf: "Khăn rằn", helmet: "Mũ cối", wool: "Mũ len", phones: "Tai nghe", crown: "Vương miện", flower: "Cài hoa" },
  shirts: { usual: "Áo thường ngày", brown: "Áo nâu", black: "Áo đen", white: "Áo trắng", sailor: "Áo sọc", check: "Áo caro", star: "Áo cờ đỏ sao vàng" },
  idle: "đang rảnh", red: "test đang hỏng", noPart: "không có phần trong việc này", hired: ["Em tới rồi đây!", "Luống em đâu sếp?"], got: ["Đồ ngon!", "Đưa em, đưa em!"], lost: "Tay không rồi", models: { haiku: "Nhẹ cả đầu", sonnet: "Vừa xinh", opus: "Não to ra rồi!", fable: "Em thấy hết rồi" }, bored: ["Còn ai thức không?", "Có cà phê không sếp?", "Đang chạy được, đừng đụng", "Em mơ thấy dấu chấm phẩy"], buffalo: "Trâu nhà ai vậy?", party: "Gộp rồi!",
};
