import type { Lang } from "../team/jobs";

type Takeaway = {
  take: string; close: string; back: string; mine: string; print: string; printWhy: string; text: string; textWhy: string; file: string; fileWhy: string;
  redo: string; redoWhy: string; prompt: string; oneByOne: string; oneByOneWhy: string; copy: string; copied: string; failed: string; sample: string; check: string;
  past: string; pastWhy: string; remove: string; real: string; demo: string;
};

const EN: Takeaway = {
  take: "Take it home", close: "Close", back: "Back to the list", mine: "Keep this result", print: "Print or save as PDF", printWhy: "To hand out or send", text: "Copy it all", textWhy: "Paste into Word or Google Docs", file: "Download as text", fileWhy: "A plain file, result.md",
  redo: "Do it again with your own facts, for free", redoWhy: "Copy this prompt and paste it into a free AI chat such as ChatGPT, Gemini, Claude or DeepSeek. It asks that AI to split, do and check the job the way the team did.", prompt: "Copy the prompt",
  oneByOne: "Or one chat for each part", oneByOneWhy: "Slower and more careful. Open a new chat for each part, and paste in the files it asks for.", copy: "Copy", copied: "Copied", failed: "The browser did not allow copying.",
  sample: "This result is a sample. Names, prices and numbers in it are made up, so change them before you use it.", check: "To check yourself",
  past: "Jobs you did", pastWhy: "Kept in this browser only. The last six.", remove: "Remove", real: "Real AI", demo: "Sample",
};
const VI: Takeaway = {
  take: "Mang về dùng", close: "Đóng", back: "Về danh sách", mine: "Giữ kết quả này", print: "In hoặc lưu PDF", printWhy: "Để phát hoặc gửi cho người khác", text: "Chép tất cả", textWhy: "Dán vào Word hoặc Google Docs", file: "Tải bản chữ", fileWhy: "File chữ thường, result.md",
  redo: "Làm lại với thông tin của bạn, miễn phí", redoWhy: "Chép câu lệnh này rồi dán vào một chat AI miễn phí như ChatGPT, Gemini, Claude hay DeepSeek. AI đó sẽ chia việc, làm và kiểm tra theo đúng cách cả đội vừa làm.", prompt: "Chép câu lệnh",
  oneByOne: "Hoặc mỗi phần một đoạn chat", oneByOneWhy: "Lâu hơn nhưng kỹ hơn. Mỗi phần mở một đoạn chat mới, rồi dán thêm những file nó cần.", copy: "Chép", copied: "Đã chép", failed: "Trình duyệt không cho chép.",
  sample: "Đây là kết quả mẫu. Tên, giá và con số trong đó là ví dụ, bạn nhớ thay trước khi dùng.", check: "Bạn tự xem lại",
  past: "Việc đã làm", pastWhy: "Chỉ lưu trong trình duyệt này, sáu việc gần nhất.", remove: "Xóa", real: "AI thật", demo: "Bản mẫu",
};
export const takeaway = (lang: Lang) => (lang === "vi" ? VI : EN);
