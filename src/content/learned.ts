import type { Lang } from "@/team/jobs";
import type { ClassLesson } from "./class";

type Words = {
  title: string; intro: string; found: (n: number, of: number) => string; all: string; open: string; go: string; print: string; clear: string; sure: string; stay: string; kept: string; from: string;
  /** What to take home from each lesson. */
  rules: Record<ClassLesson, string>;
};
const EN: Words = {
  title: "What you take home", intro: "Every lesson you finish leaves one sentence here. Print the sheet and put it next to your screen.", found: (n, of) => `${n} of ${of} lessons`, all: "All done. You know more about working with AI than most people who use it.",
  open: "Not done yet", go: "Go to the lesson", print: "Print the sheet", clear: "Forget my progress", sure: "Yes, forget it", stay: "Keep it", kept: "Only this browser remembers it. No account, no name.", from: "From Floor Six, mrchaosdev.github.io/floor-six",
  rules: {
    brief: "Say how many, how much, when, and what must not happen.", split: "A good part has one owner and one thing that comes out of it.", together: "Let things run side by side. Only what really waits should wait.", goal: "Set goals you can count or point at.",
    check: "Somebody who did not write it checks it, with the source in hand.", enough: "One agent is often enough. A team pays off when parts can run side by side.", mishap: "No source, no number. One file, one owner. Ask first. Keep what is paid for.",
  },
};
const VI: Words = {
  title: "Mang về được gì", intro: "Xong bài nào thì câu đáng nhớ của bài đó hiện ở đây. In ra, dán cạnh màn hình mà dùng.", found: (n, of) => `${n} trên ${of} bài`, all: "Xong hết rồi! Bạn biết giao việc cho AI rành hơn khối người đang dùng nó.",
  open: "Chưa làm", go: "Tới bài này", print: "In tờ này", clear: "Xóa tiến độ", sure: "Xóa thật", stay: "Giữ lại", kept: "Chỉ trình duyệt này nhớ. Không cần tài khoản, không hỏi tên.", from: "Từ Floor Six, mrchaosdev.github.io/floor-six",
  rules: {
    brief: "Ghi rõ mấy người, bao nhiêu tiền, khi nào, và điều gì không được xảy ra.", split: "Một phần tốt có một người làm và một thứ làm ra.", together: "Cho làm song song. Chỉ bắt chờ khi thật sự phải chờ.", goal: "Đặt tiêu chí đếm được hoặc chỉ ra được.",
    check: "Người không viết bài thì kiểm tra, và phải có bản gốc trong tay.", enough: "Nhiều khi một agent là đủ. Có phần làm song song được thì mới cần cả đội.", mishap: "Không nguồn thì bỏ số. Một file một chủ. Hỏi trước khi làm. Phần đã trả tiền thì giữ.",
  },
};
export const learnedWords = (lang: Lang) => (lang === "vi" ? VI : EN);
