import type { Lang } from "@/team/jobs";
import type { Why } from "@/team/files/read";

const EN = {
  add: "Add your file", kinds: "PDF, Word, Excel, CSV or text, up to 20 MB. Read on this computer.", reading: "Reading...", list: "Your files", remove: "Remove", close: "Put away",
  letters: (n: number) => `${n.toLocaleString("en-GB")} letters`, pages: (n: number) => `${n} ${n === 1 ? "page" : "pages"}`, sheets: (n: number) => `${n} ${n === 1 ? "sheet" : "sheets"}`,
  cut: "only the first part", show: "See what was read", many: (n: number) => `At most ${n} files for one job.`,
  sent: "The words you see here go to the makers whose models read the file. The file itself stays here.",
  free: "The free version does not read files, and nothing is sent. Copy the words with your request and paste them into any AI chat.", copy: "Copy request and files", copied: "Copied", failed: "The browser did not copy it. Open a file below and copy it from there.",
  about: (what: string) => `A file the customer gave for this job${what ? `, ${what}` : ""}`,
  why: {
    big: "It is too big. At most 20 MB.", kind: "This kind of file cannot be read here.", old: "That is an old Word or Excel file. Save it as .docx or .xlsx first.", picture: "Pictures cannot be read here yet. Type what matters into your request.",
    locked: "It has a password. Save a copy without one.", broken: "The file is damaged and cannot be read.", empty: "There are no words in it. A scanned page is a picture.", slow: "It took too long, so it was stopped.",
  } satisfies Record<Why, string>,
};
const VI: typeof EN = {
  add: "Thêm file của bạn", kinds: "PDF, Word, Excel, CSV hoặc chữ, tới 20 MB. Đọc ngay trên máy này.", reading: "Đang đọc...", list: "File của bạn", remove: "Bỏ", close: "Cất",
  letters: (n) => `${n.toLocaleString("vi-VN")} chữ cái`, pages: (n) => `${n} trang`, sheets: (n) => `${n} bảng tính`,
  cut: "chỉ lấy phần đầu", show: "Xem phần đã đọc", many: (n) => `Mỗi việc nhiều nhất ${n} file.`,
  sent: "Phần chữ bạn xem được ở đây sẽ gửi tới hãng có model đọc file. Bản thân file thì ở lại máy.",
  free: "Bản miễn phí không đọc file, và không gửi gì đi. Bạn chép phần chữ kèm yêu cầu rồi dán vào một chat AI bất kỳ.", copy: "Chép yêu cầu và file", copied: "Đã chép", failed: "Trình duyệt không cho chép. Bạn mở file ở dưới rồi chép tay nhé.",
  about: (what) => `File khách đưa cho việc này${what ? `, ${what}` : ""}`,
  why: {
    big: "File lớn quá. Nhiều nhất 20 MB.", kind: "Ở đây không đọc được loại file này.", old: "Đây là file Word hoặc Excel kiểu cũ. Bạn lưu lại thành .docx hoặc .xlsx trước nhé.", picture: "Ở đây chưa đọc được ảnh. Bạn gõ phần quan trọng vào yêu cầu nhé.",
    locked: "File có mật khẩu. Bạn lưu một bản không có mật khẩu nhé.", broken: "File bị hỏng, không đọc được.", empty: "File không có chữ nào. Trang scan thật ra là ảnh.", slow: "Đọc lâu quá nên đã dừng.",
  },
};
export const fileWords = (lang: Lang) => (lang === "vi" ? VI : EN);
