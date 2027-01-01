import type { Lang } from "@/team/jobs";

/** The lessons a teacher can choose from, by the id of their place on the page. The order is part of every link that was ever sent. */
export const CLASS_LESSONS = ["brief", "split", "together", "goal", "check", "enough", "mishap"] as const;
export type ClassLesson = (typeof CLASS_LESSONS)[number];
export type ClassPlan = { lang: Lang; lessons: ClassLesson[]; /** A job everybody does, or nothing. */ ask: string };
export const CLASS_ASK = 200;

type Words = { make: string; makeWhy: string; lessons: string; job: string; jobHint: string; copy: string; copied: string; byHand: string; privacy: string; title: string; intro: string; run: string; all: string; broken: string; show: string };
const EN: Words = {
  make: "For teachers", makeWhy: "Choose what your class does and send everyone the same link. No accounts.", lessons: "Lessons", job: "A job for everybody, if you like", jobHint: "Plan a class trip for 28 pupils",
  copy: "Copy the link for the class", copied: "Copied. Paste it where your class can see it.", byHand: "The browser did not allow copying. Take the link from here:", privacy: "Your choice is inside the link. Nobody’s name, answers or results are collected, so you do not see how far they are either.",
  title: "Today’s work for your class", intro: "Your teacher chose this. Nothing you do here is sent to anyone.", run: "Give the team this job", all: "Show the whole page", broken: "This class link is not complete. Ask your teacher to send it again.", show: "Show it on the big screen",
};
const VI: Words = {
  make: "Dành cho giáo viên", makeWhy: "Chọn bài cho lớp rồi gửi mọi người cùng một link. Không cần tài khoản.", lessons: "Bài học", job: "Một việc cho cả lớp cùng làm, nếu muốn", jobHint: "Tổ chức dã ngoại cho lớp 40 học sinh",
  copy: "Chép link cho lớp", copied: "Đã chép. Bạn dán vào nơi cả lớp thấy nhé.", byHand: "Trình duyệt không cho chép. Bạn lấy link ở đây:", privacy: "Bài bạn chọn nằm ngay trong link. Trang không thu tên, câu trả lời hay kết quả của ai, nên bạn cũng không xem được em nào làm tới đâu.",
  title: "Bài của lớp hôm nay", intro: "Giáo viên đã chọn sẵn. Những gì bạn làm ở đây không gửi cho ai cả.", run: "Giao việc này cho cả đội", all: "Xem cả trang", broken: "Link của lớp bị thiếu một đoạn. Bạn nhờ giáo viên gửi lại nhé.", show: "Trình chiếu",
};
export const classWords = (lang: Lang) => (lang === "vi" ? VI : EN);
