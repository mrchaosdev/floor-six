import type { Lang } from "@/team/jobs";

/** A line of a change: it stays, it goes out or it comes in. */
export type CodeLine = [sign: " " | "-" | "+", text: string];
/** One change to check. `wrong` are the lines with the mistake, and there are none when the change is fine. */
export type CodeRound = { name: string; job: string; path: string; lines: CodeLine[]; wrong: number[]; why: string };

export type CheckerDevWords = {
  title: string; intro: string; job: string; tap: string; none: string; show: string; fine: string; slipThere: string; allFine: string; right: string; shown: string; signs: { "-": string; "+": string };
  next: string; finish: string; again: string; round: (n: number, of: number) => string; score: (n: number, of: number) => string; lesson: string; copy: string; copied: string; copyFailed: string; prompt: string; rounds: CodeRound[];
};

const EN: CheckerDevWords = {
  title: "Now check a change in code", intro: "Red lines with − go out, green lines with + come in. Does the change do what was asked, and nothing else? Tap the line that is wrong.",
  job: "The job", tap: "Lines that changed", none: "This change is fine", show: "Show me", signs: { "-": "goes out", "+": "comes in" },
  fine: "That line is fine. Look again.", slipThere: "There is a mistake. Read the job once more, then each line.", allFine: "That line is fine too. Is there a mistake at all?", right: "Found it.", shown: "Here it is.",
  next: "Next change", finish: "See how you did", again: "Play again", round: (n, of) => `${n} of ${of}`, score: (n, of) => `You got ${n} of ${of} right the first time`,
  lesson: "You did not have to know the language. You read the job, then the red lines, then the green ones, and asked of each: was this wanted?",
  copy: "Copy a prompt for checking code", copied: "Copied. Paste it into a new chat, then add the job and the change.", copyFailed: "The browser did not allow copying. Select the text and copy it yourself.",
  prompt: "You check a change in code that somebody else made. You did not write it.\n\nRead the job first, then every line that goes out, then every line that comes in.\nReport a line when it does not do what the job says, when nobody asked for it, when it takes away a check or a test, or when it contains a password or a key.\nFor each problem: quote the line, say what goes wrong and give one example where it does.\nIf a test was changed, say whether the test or the code was wrong.\nIf everything is fine, say so. Do not invent problems, and do not rewrite the code.\n\nJOB:\n[paste here]\n\nCHANGE:\n[paste here]",
  rounds: [
    { name: "Tidy up", job: "Remove the line that prints the cart for testing.", path: "src/checkout.js", lines: [[" ", "function pay(cart) {"], ["-", "  console.log(cart);"], ["-", "  if (cart.length === 0) return;"], [" ", "  charge(cart.total);"], [" ", "}"]], wrong: [2], why: "The check for an empty cart went out as well. Now somebody can pay for nothing. Read red lines as closely as green ones." },
    { name: "Free shipping", job: "Orders of $100 or more ship for free. All others pay $5.", path: "src/shipping.js", lines: [[" ", "function shipping(total) {"], ["-", "  return 5;"], ["+", "  if (total > 100) return 0;"], ["+", "  return 5;"], [" ", "}"]], wrong: [2], why: "An order of exactly $100 still pays, because > means more than. \"100 or more\" is >=. Always try the number right at the edge." },
    { name: "A green button", job: "Make the save button green.", path: "src/editor.js", lines: [[" ", "const editor = {"], ["-", "  buttonColor: \"grey\","], ["+", "  buttonColor: \"green\","], ["-", "  autosave: true,"], ["+", "  autosave: false,"], [" ", "};"]], wrong: [3, 4], why: "The button is green, but saving by itself was switched off, and nobody asked for that. A change should do its job and nothing else." },
    { name: "A greeting", job: "Greet people by name. Say \"Hello, guest\" when there is no name.", path: "src/greeting.js", lines: [[" ", "function greeting(name) {"], ["-", "  return \"Hello, \" + name;"], ["+", "  const who = name || \"guest\";"], ["+", "  return \"Hello, \" + who;"], [" ", "}"]], wrong: [], why: "With a name it greets by name, without one it says guest, and nothing else changed. Being able to say yes is part of checking." },
    { name: "A red test", job: "A test fails: tax on 1148 cents should be 115, but we get 114. Fix it.", path: "test/tax.test.js", lines: [[" ", "test(\"rounds to the nearest cent\", () => {"], ["-", "  assert.equal(taxOf(1148), 115);"], ["+", "  assert.equal(taxOf(1148), 114);"], [" ", "});"]], wrong: [1, 2], why: "The test is green now because it asks for the wrong number. The tax is still one cent off. When a test changes, ask why before you trust the green." },
    { name: "The weather", job: "Show the weather for the city that was typed in.", path: "src/weather.js", lines: [[" ", "async function weather(city) {"], ["+", "  const key = \"wx-4711-secret\";"], ["+", "  const url = `/weather?city=${encodeURIComponent(city)}`;"], ["+", "  return ask(url, key);"], [" ", "}"]], wrong: [1], why: "The key is written into the code. Everybody who can read the project can use it, and git remembers it even after the line is deleted." },
  ],
};

const VI: CheckerDevWords = {
  title: "Giờ thử soát một bản sửa code", intro: "Dòng đỏ có dấu − bị bỏ, dòng xanh có dấu + được thêm. Bản sửa có làm đúng việc được giao, và chỉ việc đó thôi không? Bấm vào dòng sai.",
  job: "Việc được giao", tap: "Các dòng đã đổi", none: "Bản sửa này ổn", show: "Chỉ cho mình", signs: { "-": "bị bỏ", "+": "được thêm" },
  fine: "Dòng này ổn. Bạn xem lại nhé.", slipThere: "Có một chỗ sai đấy. Đọc lại việc được giao, rồi đọc từng dòng.", allFine: "Dòng này cũng ổn. Liệu có chỗ nào sai thật không?", right: "Đúng rồi.", shown: "Đây nhé.",
  next: "Bản sửa tiếp theo", finish: "Xem kết quả", again: "Chơi lại", round: (n, of) => `${n} trên ${of}`, score: (n, of) => `Bạn đúng ngay lần đầu ${n} trên ${of} bài`,
  lesson: "Bạn không cần rành ngôn ngữ lập trình. Bạn đọc việc được giao, đọc dòng đỏ, đọc dòng xanh, và với mỗi dòng tự hỏi: có ai cần chỗ này không?",
  copy: "Chép câu lệnh soát code", copied: "Đã chép. Mở một đoạn chat mới, dán vào, rồi thêm việc được giao và bản sửa.", copyFailed: "Trình duyệt không cho chép. Bạn bôi đen đoạn chữ rồi tự chép nhé.",
  prompt: "Bạn soát một bản sửa code do người khác làm. Bạn không phải người viết.\n\nĐọc việc được giao trước, rồi mọi dòng bị bỏ, rồi mọi dòng được thêm.\nBáo một dòng khi nó không làm đúng việc được giao, khi không ai yêu cầu nó, khi nó bỏ đi một chỗ kiểm tra hay một test, hoặc khi nó chứa mật khẩu hay key.\nVới mỗi lỗi: chép lại dòng đó, nói sai ở đâu và cho một ví dụ bị sai.\nNếu có test bị đổi, nói rõ test sai hay code sai.\nNếu mọi thứ ổn thì nói là ổn. Đừng bịa ra lỗi, và đừng viết lại code.\n\nVIỆC ĐƯỢC GIAO:\n[dán vào đây]\n\nBẢN SỬA:\n[dán vào đây]",
  rounds: [
    { name: "Dọn code", job: "Bỏ dòng in giỏ hàng ra để thử.", path: "src/checkout.js", lines: EN.rounds[0].lines, wrong: [2], why: "Dòng kiểm tra giỏ trống cũng bị bỏ theo. Giờ giỏ không có gì vẫn bị tính tiền. Dòng đỏ cũng phải đọc kỹ như dòng xanh." },
    { name: "Miễn phí giao hàng", job: "Đơn từ 100 đô trở lên được miễn phí giao hàng. Còn lại trả 5 đô.", path: "src/shipping.js", lines: EN.rounds[1].lines, wrong: [2], why: "Đơn đúng 100 đô vẫn bị tính phí, vì > là lớn hơn. \"Từ 100 trở lên\" phải là >=. Luôn thử con số nằm ngay ở ranh giới." },
    { name: "Nút màu xanh", job: "Đổi nút lưu sang màu xanh lá.", path: "src/editor.js", lines: EN.rounds[2].lines, wrong: [3, 4], why: "Nút đã xanh, nhưng phần tự động lưu bị tắt mà không ai yêu cầu. Một bản sửa chỉ nên làm đúng việc của nó." },
    { name: "Lời chào", job: "Chào bằng tên. Không có tên thì ghi \"Hello, guest\".", path: "src/greeting.js", lines: EN.rounds[3].lines, wrong: [], why: "Có tên thì chào tên, không có thì ghi guest, ngoài ra không đổi gì. Biết nói \"ổn\" cũng là một phần của việc soát." },
    { name: "Test bị đỏ", job: "Có test hỏng: thuế của 1148 xu phải là 115 mà đang ra 114. Sửa đi.", path: "test/tax.test.js", lines: EN.rounds[4].lines, wrong: [1, 2], why: "Test xanh chỉ vì nó đòi con số sai. Tiền thuế vẫn thiếu một xu. Thấy test bị sửa thì hỏi lý do trước khi tin màu xanh." },
    { name: "Thời tiết", job: "Hiện thời tiết của thành phố người dùng gõ vào.", path: "src/weather.js", lines: EN.rounds[5].lines, wrong: [1], why: "Key bị viết thẳng vào code. Ai đọc được dự án là dùng được key đó, và git vẫn nhớ kể cả khi xóa dòng này." },
  ],
};

export const checkerDev = (lang: Lang): CheckerDevWords => (lang === "vi" ? VI : EN);
