import type { Lang } from "@/team/jobs";

/** Every page there is. The build writes one file for each, so an address works when it is opened directly. */
export const PAGES = ["work", "learn", "plan", "team", "connect", "help"] as const;
export type PageId = (typeof PAGES)[number];

const FOLDER: Record<PageId, string> = { work: "", learn: "learn/", plan: "plan/", team: "team/", connect: "connect/", help: "help/" };

/** `base` is the folder the whole site is in, with a slash at both ends. */
export const addressOf = (page: PageId, base: string) => base + FOLDER[page];

/** Null for an address that is none of ours. */
export function pageAt(pathname: string, base: string): PageId | null {
  const path = `${pathname.replace(/index\.html$/, "").replace(/\/+$/, "")}/`;
  return PAGES.find((page) => addressOf(page, base) === path) ?? null;
}

/** When everything was one long page these were its parts. Links to them are still around. */
const PARTS: Record<string, PageId> = { floor: "work", timesheet: "learn", check: "learn", enough: "learn", plan: "plan", staff: "team", api: "connect", questions: "help" };
export const pageOfPart = (hash: string): PageId | null => (Object.hasOwn(PARTS, hash.slice(1)) ? PARTS[hash.slice(1)] : null);

type About = {
  /** In the tab, and when somebody sends the link. */
  title: string;
  about: string;
  /** Where to go from here, and why. */
  next: [PageId, string];
};

const EN: Record<PageId, About> = {
  work: { title: "Floor Six: see how a team of AI agents works", about: "Watch six agents split a job, work side by side and check each other. Then plan a job yourself.", next: ["learn", "Learn when a team is worth it"] },
  learn: { title: "One agent or a team? | Floor Six", about: "Change the parts and see who finishes first. Then find the mistake in a draft yourself.", next: ["plan", "Now split a job yourself"] },
  plan: { title: "Plan a job for AI agents | Floor Six", about: "Split a job, get advice on your plan, and let the team run it. Share it as a link.", next: ["team", "See who does the work"] },
  team: { title: "The six agents and their models | Floor Six", about: "What each agent does, what it must never do, and which model it runs on.", next: ["connect", "Let real AI do the work"] },
  connect: { title: "Connect your own AI | Floor Six", about: "Claude, GPT, Gemini, DeepSeek, GLM or Ollama on your own computer, with the price of every model.", next: ["work", "Give the team a job"] },
  help: { title: "Questions and plain words | Floor Six", about: "What agent, model, token and API mean, and how to run Floor Six on your own computer.", next: ["work", "Give the team a job"] },
};
const VI: Record<PageId, About> = {
  work: { title: "Floor Six: xem một đội AI chia việc", about: "Giao một việc, xem sáu agent chia nhau làm, kiểm tra nhau rồi đưa bạn kết quả.", next: ["learn", "Học thử: khi nào mới cần cả đội"] },
  learn: { title: "Một agent hay cả đội? | Floor Six", about: "Đổi số phần rồi xem bên nào xong trước. Sau đó tự tìm lỗi trong một bản nháp.", next: ["plan", "Giờ tự chia một việc xem sao"] },
  plan: { title: "Tự chia việc cho AI | Floor Six", about: "Chia việc thành từng phần, nghe góp ý, cho cả đội chạy thử rồi gửi cho bạn bè.", next: ["team", "Xem ai sẽ làm việc đó"] },
  team: { title: "Sáu người và model của họ | Floor Six", about: "Mỗi người làm gì, không được làm gì, và dùng model nào.", next: ["connect", "Cho AI thật vào làm"] },
  connect: { title: "Nối API của bạn | Floor Six", about: "Claude, GPT, Gemini, DeepSeek, GLM hoặc Ollama trên máy bạn, kèm giá từng model.", next: ["work", "Giao việc cho cả đội"] },
  help: { title: "Hỏi đáp và từ khó | Floor Six", about: "Agent, model, token, API là gì, và cách chạy Floor Six trên máy bạn.", next: ["work", "Giao việc cho cả đội"] },
};
export const aboutPage = (page: PageId, lang: Lang): About => (lang === "vi" ? VI : EN)[page];

export const pageWords = (lang: Lang) => (lang === "vi"
  ? { next: "Tiếp theo", learnTitle: "Học thử trong vài phút", learnIntro: "Hai bài nhỏ: khi nào cần cả đội, và vì sao phải có người kiểm tra. Bấm thử, không sợ sai.", back: "Xem", done: "Xong rồi! Kết quả đang chờ bạn.", parts: (done: number, all: number) => `${done}/${all} phần` }
  : { next: "Next", learnTitle: "Learn it in a few minutes", learnIntro: "Two small lessons: when a team is worth it, and why somebody has to check. Try things, nothing can break.", back: "Look", done: "Done! Your result is waiting.", parts: (done: number, all: number) => `${done} of ${all} parts` });
