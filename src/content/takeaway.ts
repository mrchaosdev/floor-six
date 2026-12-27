import type { Lang } from "../team/jobs";

type Takeaway = {
  take: string; close: string; back: string; mine: string; print: string; printWhy: string; text: string; textWhy: string; file: string; fileWhy: string;
  redo: string; redoWhy: string; prompt: string; oneByOne: string; oneByOneWhy: string; copy: string; copied: string; failed: string; sample: string; check: string;
  fill: string; fillWhy: string; edit: string; editWhy: string; left: (n: number) => string; full: string; next: string; filled: string; gap: string; mineToo: string;
  past: string; pastWhy: string; remove: string; real: string; demo: string; find: string; none: string; again: string; redoIt: string; lost: (n: number) => string;
  /** Who wrote it, on the paper itself: the name, and what that means for you. */
  origin: { sample: [string, string]; real: [string, string]; edited: string };
};

const EN: Takeaway = {
  take: "Take it home", close: "Close", back: "Back to the list", mine: "Keep this result", print: "Print or save as PDF", printWhy: "To hand out or send", text: "Copy it all", textWhy: "Paste into Word or Google Docs", file: "Download as text", fileWhy: "A plain text file",
  redo: "Do it again with your own facts, for free", redoWhy: "Copy this prompt and paste it into a free AI chat such as ChatGPT, Gemini, Claude or DeepSeek. It asks that AI to split, do and check the job the way the team did.", prompt: "Copy the prompt",
  oneByOne: "Or one chat for each part", oneByOneWhy: "Slower and more careful. Open a new chat for each part, and paste in the files it asks for.", copy: "Copy", copied: "Copied", failed: "The browser did not allow copying.",
  sample: "This result is a sample. Names, prices and numbers in it are made up, so change them before you use it.", check: "To check yourself",
  fill: "Fill the blanks", fillWhy: "Press a yellow gap and type. You need not fill them all: print it and write the rest by hand. Any other word can be changed too. It is saved in this browser as you go.", edit: "Write on it", editWhy: "Put in your own names, dates and prices",
  left: (n) => (n === 1 ? "1 blank left" : `${n} blanks left`), full: "Nothing left blank", next: "Next blank", filled: "Done", gap: "Blank to fill in",
  mineToo: "I filled in this draft myself. Use these facts and do not change them:",
  past: "Jobs you did", pastWhy: "Kept in this browser only, up to 50.", remove: "Remove", real: "Real AI", demo: "Sample",
  find: "Find a job", none: "No job with these words.", again: "Do it again, with another request", redoIt: "Do it again", lost: (n) => `This browser has no room left, so ${n === 1 ? "the oldest job was" : `the ${n} oldest jobs were`} removed. Delete some to make room.`,
  origin: { sample: ["Sample, prepared beforehand", "No AI wrote this. Names, prices and numbers are examples, so put in your own."], real: ["Written by a real AI", "It can be wrong. Check names, prices and numbers before you use it."], edited: "You changed it since." },
};
const VI: Takeaway = {
  take: "Mang về dùng", close: "Đóng", back: "Về danh sách", mine: "Giữ kết quả này", print: "In hoặc lưu PDF", printWhy: "Để phát hoặc gửi cho người khác", text: "Chép tất cả", textWhy: "Dán vào Word hoặc Google Docs", file: "Tải bản chữ", fileWhy: "File chữ thường",
  redo: "Làm lại với thông tin của bạn, miễn phí", redoWhy: "Chép câu lệnh này rồi dán vào một chat AI miễn phí như ChatGPT, Gemini, Claude hay DeepSeek. AI đó sẽ chia việc, làm và kiểm tra theo đúng cách cả đội vừa làm.", prompt: "Chép câu lệnh",
  oneByOne: "Hoặc mỗi phần một đoạn chat", oneByOneWhy: "Lâu hơn nhưng kỹ hơn. Mỗi phần mở một đoạn chat mới, rồi dán thêm những file nó cần.", copy: "Chép", copied: "Đã chép", failed: "Trình duyệt không cho chép.",
  sample: "Đây là kết quả mẫu. Tên, giá và con số trong đó là ví dụ, bạn nhớ thay trước khi dùng.", check: "Bạn tự xem lại",
  fill: "Điền chỗ trống", fillWhy: "Bấm vào ô vàng rồi gõ. Không cần điền hết, chỗ nào trống thì in ra viết tay cũng được. Chữ khác cũng sửa được. Bạn gõ tới đâu, trình duyệt lưu tới đó.", edit: "Sửa trên giấy", editWhy: "Thay bằng tên, ngày và giá của bạn",
  left: (n) => `Còn ${n} chỗ trống`, full: "Không còn chỗ trống", next: "Chỗ tiếp theo", filled: "Xong", gap: "Chỗ trống cần điền",
  mineToo: "Mình đã tự điền bản nháp dưới đây. Hãy dùng đúng các thông tin này, đừng đổi:",
  past: "Việc đã làm", pastWhy: "Chỉ lưu trong trình duyệt này, tối đa 50 việc.", remove: "Xóa", real: "AI thật", demo: "Bản mẫu",
  find: "Tìm việc", none: "Không có việc nào khớp.", again: "Làm lại với đề khác", redoIt: "Làm lại", lost: (n) => `Trình duyệt hết chỗ lưu nên đã bỏ ${n} việc cũ nhất. Xóa bớt để có chỗ.`,
  origin: { sample: ["Bản mẫu soạn sẵn", "Không phải AI viết. Tên, giá và con số chỉ là ví dụ, bạn thay bằng của bạn."], real: ["AI thật viết", "AI có thể sai. Xem lại tên, giá và con số trước khi dùng."], edited: "Bạn đã sửa lại." },
};
export const takeaway = (lang: Lang) => (lang === "vi" ? VI : EN);
