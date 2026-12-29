import type { Lang } from "@/team/jobs";

/** A job that is written already, up to the part that only you know. That part stands between ‹ and ›. */
export type Recipe = { name: string; text: string };

export const RECIPES: Record<Lang, Recipe[]> = {
  en: [
    { name: "Fix a bug", text: "This goes wrong: ‹what you see, and what it should be›.\nFirst write a test that fails because of it. Then find the cause and fix that, not the sign of it. Leave everything else alone." },
    { name: "Add tests", text: "Write tests for ‹file or function›.\nCover the usual case, the borders and wrong input. Do not change the code: when a test finds a mistake, tell me." },
    { name: "Build something new", text: "Build ‹what it should do, for whom›.\nFollow how the project does such things already, and add no new library. Write tests for it." },
    { name: "Clean up", text: "Make ‹file or folder› easier to read without changing what it does.\nRun the tests before and after. Take small steps, and rename nothing that others use." },
    { name: "Look it over", text: "Read ‹file or folder› and write docs/review.md: what is wrong, how bad it is, where it is, and how to fix it. Begin with the worst.\nChange nothing else." },
    { name: "Write it down", text: "Write a guide to ‹part of the project› for somebody who sees it for the first time: what it is for, how to run it, and one example that works.\nCheck every command you write." },
  ],
  vi: [
    { name: "Sửa lỗi", text: "Chỗ này sai: ‹bạn thấy gì, đúng ra phải thế nào›.\nTrước hết viết một test hỏng vì lỗi đó. Rồi tìm nguyên nhân và sửa tận gốc, đừng che dấu hiệu. Những chỗ khác giữ nguyên." },
    { name: "Thêm test", text: "Viết test cho ‹file hoặc hàm›.\nThử trường hợp thường gặp, các giá trị ở biên và dữ liệu sai. Đừng sửa code: test lộ ra lỗi thì báo cho tôi." },
    { name: "Làm tính năng mới", text: "Làm ‹nó làm gì, cho ai›.\nTheo cách dự án đang làm những thứ tương tự, không thêm thư viện mới. Viết test cho nó." },
    { name: "Dọn code", text: "Làm cho ‹file hoặc thư mục› dễ đọc hơn mà không đổi cách nó chạy.\nChạy test trước và sau. Đi từng bước nhỏ, đừng đổi tên thứ mà chỗ khác đang dùng." },
    { name: "Soát lại", text: "Đọc ‹file hoặc thư mục› rồi viết docs/review.md: sai gì, nặng tới đâu, ở chỗ nào, sửa sao. Cái nặng nhất viết trước.\nKhông sửa gì khác." },
    { name: "Viết hướng dẫn", text: "Viết hướng dẫn về ‹phần nào của dự án› cho người mới thấy lần đầu: để làm gì, chạy thế nào, và một ví dụ chạy được.\nLệnh nào viết ra cũng phải chạy thử." },
  ],
};

/** Where the part is that only the person knows. */
export function gapIn(text: string): [number, number] | null {
  const from = text.indexOf("‹"), to = text.indexOf("›", from);
  return from < 0 || to < 0 ? null : [from, to + 1];
}
