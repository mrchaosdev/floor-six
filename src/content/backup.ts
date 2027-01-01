import type { Lang } from "@/team/jobs";
import type { Added, Kept, Trouble } from "@/team/backup";

type Words = { title: string; intro: string; here: (kept: Kept) => string; save: string; saved: string; take: string; took: (added: Added) => string; nothing: string; reload: string; trouble: Record<Trouble | "big", string>; note: string };
const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const EN: Words = {
  title: "Take your things along", intro: "Your finished jobs, teams, plans and lessons are only in this browser. Put them into one file before you change computers or clear the browser.",
  here: ({ jobs, teams, people, plans, learned }) => `Here now: ${some(jobs, "job", "jobs")}, ${some(teams, "team", "teams")}, ${people ? `${some(people, "person you added", "people you added")}, ` : ""}${some(plans, "plan", "plans")}, ${some(learned, "lesson", "lessons")}.`,
  save: "Save everything as a file", saved: "Saved. Look in your downloads.", take: "Add a file to what is here",
  took: ({ jobs, teams, people, plans, learned, left }) => `Added: ${some(jobs, "job", "jobs")}, ${some(teams, "team", "teams")}, ${people ? `${some(people, "person you added", "people you added")}, ` : ""}${some(plans, "plan", "plans")}, ${some(learned, "lesson", "lessons")}.${left ? ` ${left} did not fit or could not be read.` : ""}`,
  nothing: "Everything in this file is here already.", reload: "Show it",
  trouble: { broken: "This is not a file from Floor Six, or it is damaged. Nothing was changed.", newer: "This file is from a newer Floor Six. Reload the page and try again. Nothing was changed.", full: "The browser has no room for it. Delete a few old jobs first. Nothing was changed.", big: "This file is too big to be one of ours. Nothing was changed." },
  note: "The file holds what you typed in your jobs, so mind who gets it. API keys are never in it.",
};
const VI: Words = {
  title: "Mang đồ của bạn theo", intro: "Việc đã làm, đội, kế hoạch và bài đã học chỉ nằm trong trình duyệt này. Trước khi đổi máy hoặc xóa trình duyệt, bạn cất hết vào một file nhé.",
  here: ({ jobs, teams, people, plans, learned }) => `Đang có: ${jobs} việc, ${teams} đội, ${people ? `${people} người bạn thêm, ` : ""}${plans} kế hoạch, ${learned} bài học.`,
  save: "Cất tất cả vào một file", saved: "Đã cất. Bạn xem trong thư mục tải về.", take: "Thêm file vào đây",
  took: ({ jobs, teams, people, plans, learned, left }) => `Đã thêm: ${jobs} việc, ${teams} đội, ${people ? `${people} người bạn thêm, ` : ""}${plans} kế hoạch, ${learned} bài học.${left ? ` Còn ${left} thứ hết chỗ hoặc không đọc được.` : ""}`,
  nothing: "Mọi thứ trong file này ở đây đều có rồi.", reload: "Xem luôn",
  trouble: { broken: "File này không phải của Floor Six, hoặc đã hỏng. Chưa có gì thay đổi.", newer: "File này của bản Floor Six mới hơn. Bạn tải lại trang rồi thử lại. Chưa có gì thay đổi.", full: "Trình duyệt hết chỗ. Bạn xóa bớt vài việc cũ trước nhé. Chưa có gì thay đổi.", big: "File này to quá, không phải của Floor Six. Chưa có gì thay đổi." },
  note: "Trong file có những gì bạn gõ khi giao việc, nên để ý người nhận. API key không bao giờ nằm trong đó.",
};
export const backupWords = (lang: Lang) => (lang === "vi" ? VI : EN);
