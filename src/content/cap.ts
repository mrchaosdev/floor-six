import type { Lang } from "@/team/jobs";

type Words = {
  /** Why nobody goes on, in the middle of a sentence of the lead. */
  reached: (limit: string) => string; more: (more: string) => string; given: (limit: string) => string;
  guess: (low: string, high: string, few: number, many: number) => string; unknown: string; why: string;
  title: string; stop: string; none: string; label: string; wrong: string; note: string;
};
const EN: Words = {
  reached: (limit) => `this job has used the ${limit} you allowed.`, more: (more) => `Allow ${more} more`, given: (limit) => `Thank you. I ask again at ${limit}.`,
  guess: (low, high, few, many) => `About ${low} to ${high}, ${few} to ${many} calls.`, unknown: "Nobody knows the price of one of these models, so the limit does not see what it costs.", why: "Little when nothing is sent back, much when every part is. A guess, not a promise.",
  title: "A limit for every job", stop: "Ask me at $", none: "No limit", label: "Dollars for one job", wrong: "Type an amount, like 0.50",
  note: "At the limit nobody asks a model again until you say yes. Calls already on their way still count, so it can end a little above. Set a limit at the maker as well.",
};
const VI: Words = {
  reached: (limit) => `việc này đã tiêu hết mức ${limit} bạn cho.`, more: (more) => `Cho thêm ${more}`, given: (limit) => `Cảm ơn bạn. Tới ${limit} mình hỏi lại.`,
  guess: (low, high, few, many) => `Khoảng ${low} tới ${high}, ${few} tới ${many} lượt gọi AI.`, unknown: "Có model không ai biết giá, nên mức tiền không canh được phần đó.", why: "Ít khi không phần nào bị trả lại, nhiều khi phần nào cũng bị. Đây là đoán, không phải hứa.",
  title: "Mức tiền cho mỗi việc", stop: "Hỏi lại khi tới $", none: "Không đặt mức", label: "Số đô la cho một việc", wrong: "Gõ một số tiền, ví dụ 0,50",
  note: "Chạm mức thì không ai gọi AI nữa cho tới khi bạn đồng ý. Lượt đang gọi dở vẫn tính, nên có thể lố một chút. Bạn nhớ đặt mức ở trang của hãng nữa.",
};
export const capWords = (lang: Lang) => (lang === "vi" ? VI : EN);
