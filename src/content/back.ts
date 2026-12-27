import type { Lang } from "../team/jobs";

type Words = {
  given: string; answer: string; skip: (who: string) => string; skipWhy: (who: string) => string; type: string;
  none: string; noneWhy: string; take: string; takeWhy: string; copy: string; copied: string; failed: string;
  close: string; here: string; blank: string; blankWhy: string; blankGet: string; other: string;
};
const EN: Words = {
  given: "You asked for", answer: "Give the job", skip: (who) => `Skip, let ${who} choose`, skipWhy: (who) => `If you skip, ${who} makes an assumption and writes it down in the plan.`, type: "Or type your answer",
  none: "The free version has nothing for this", noneWhy: "Nothing was prepared for this job, and the team will not make something up.",
  take: "Take it to a free AI chat", takeWhy: "Paste this into ChatGPT, Gemini, Claude or DeepSeek. That AI then works the way this team does.", copy: "Copy the prompt", copied: "Copied", failed: "The browser did not allow copying. Select the text instead.",
  close: "The nearest job here", here: "Jobs that are here", blank: "Do it yourself on blank sheets", blankWhy: "Four sheets with the questions already on them. You write the answers, nobody does it for you.", blankGet: "Get the blank sheets", other: "Or give another job",
};
const VI: Words = {
  given: "Bạn giao", answer: "Giao việc", skip: (who) => `Bỏ qua, ${who} tự chọn`, skipWhy: (who) => `Bỏ qua thì ${who} tự giả định và ghi lại trong kế hoạch.`, type: "Hoặc gõ câu trả lời",
  none: "Bản miễn phí chưa có việc này", noneWhy: "Chưa có bài nào soạn sẵn cho việc này, nên cả đội không làm bừa.",
  take: "Mang sang chat AI miễn phí", takeWhy: "Dán câu lệnh này vào ChatGPT, Gemini, Claude hay DeepSeek. AI đó sẽ làm theo cách của cả đội.", copy: "Chép câu lệnh", copied: "Đã chép", failed: "Trình duyệt không cho chép. Bạn bôi đen rồi chép giúp nhé.",
  close: "Việc gần nhất ở đây", here: "Những việc có sẵn", blank: "Tự làm trên phiếu trống", blankWhy: "Bốn tờ giấy ghi sẵn câu hỏi. Bạn tự điền, không ai viết thay.", blankGet: "Lấy phiếu trống", other: "Hoặc giao việc khác",
};
export const backWords = (lang: Lang) => (lang === "vi" ? VI : EN);
