import type { Lang } from "@/team/jobs";
import { JOB_PLACES, jobAddress, type JobPlace } from "./job-addresses";

/** Every page there is. The build writes one file for each, so an address works when it is opened directly. */
export const PAGES = ["work", "learn", "plan", "team", "connect", "help"] as const;
export type PageId = (typeof PAGES)[number];

const FOLDER: Record<PageId, string> = { work: "", learn: "learn/", plan: "plan/", team: "team/", connect: "connect/", help: "help/" };

/** `base` is the folder the whole site is in, with a slash at both ends. */
export const addressOf = (page: PageId, base: string) => base + FOLDER[page];

/** Where somebody is: one of the pages, or the page of a job. */
export type Place = PageId | JobPlace;
export const addressOfPlace = (place: Place, base: string) => (typeof place === "string" ? addressOf(place, base) : jobAddress(place, base));

/** Null for an address that is none of ours. */
export function placeAt(pathname: string, base: string): Place | null {
  const path = `${pathname.replace(/index\.html$/, "").replace(/\/+$/, "")}/`;
  return [...PAGES, ...JOB_PLACES].find((place) => addressOfPlace(place, base) === path) ?? null;
}

/** When everything was one long page these were its parts. Links to them are still around. */
const PARTS: Record<string, PageId> = { floor: "work", timesheet: "learn", check: "learn", enough: "learn", mishap: "learn", learned: "learn", backup: "help", traces: "help", brief: "learn", split: "learn", together: "learn", goal: "learn", class: "learn", plan: "plan", staff: "team", api: "connect", questions: "help" };
/** The link of a class may lead to the first page, because it was made on somebody's own computer. */
export const pageOfPart = (hash: string): PageId | null => (hash.startsWith("#class=") ? "learn" : Object.hasOwn(PARTS, hash.slice(1)) ? PARTS[hash.slice(1)] : null);

type About = {
  /** In the tab, and when somebody sends the link. */
  title: string;
  about: string;
  /** Where to go from here, and why. */
  next: [PageId, string];
};

const EN: Record<PageId, About> = {
  work: { title: "Floor Six: see how a team of AI agents works", about: "Watch six agents split a job, work side by side and check each other. Then plan a job yourself.", next: ["learn", "Learn when a team is worth it"] },
  learn: { title: "One agent or a team? | Floor Six", about: "Seven short lessons on handing work to AI: say it clearly, split it, work side by side, set a goal, check it, and what to do when it goes wrong.", next: ["plan", "Now split a job yourself"] },
  plan: { title: "Plan a job for AI agents | Floor Six", about: "Split a job, get advice on your plan, and let the team run it. Share it as a link.", next: ["team", "See who does the work"] },
  team: { title: "The six agents and their models | Floor Six", about: "What each agent does, what it must never do, and which model it runs on.", next: ["connect", "Let real AI do the work"] },
  connect: { title: "Connect your own AI | Floor Six", about: "Claude, GPT, Gemini, DeepSeek, GLM or Ollama on your own computer, with the price of every model.", next: ["work", "Give the team a job"] },
  help: { title: "Questions and plain words | Floor Six", about: "What agent, model, token and API mean, and how to run Floor Six on your own computer.", next: ["work", "Give the team a job"] },
};
const VI: Record<PageId, About> = {
  work: { title: "Floor Six: xem một đội AI chia việc", about: "Giao một việc, xem sáu agent chia nhau làm, kiểm tra nhau rồi đưa bạn kết quả.", next: ["learn", "Học thử: khi nào mới cần cả đội"] },
  learn: { title: "Một agent hay cả đội? | Floor Six", about: "Bảy bài ngắn về giao việc cho AI: nói cho rõ, chia phần, làm song song, đặt tiêu chí, kiểm tra, và xử lý khi có chuyện.", next: ["plan", "Giờ tự chia một việc xem sao"] },
  plan: { title: "Tự chia việc cho AI | Floor Six", about: "Chia việc thành từng phần, nghe góp ý, cho cả đội chạy thử rồi gửi cho bạn bè.", next: ["team", "Xem ai sẽ làm việc đó"] },
  team: { title: "Sáu người và model của họ | Floor Six", about: "Mỗi người làm gì, không được làm gì, và dùng model nào.", next: ["connect", "Cho AI thật vào làm"] },
  connect: { title: "Nối API của bạn | Floor Six", about: "Claude, GPT, Gemini, DeepSeek, GLM hoặc Ollama trên máy bạn, kèm giá từng model.", next: ["work", "Giao việc cho cả đội"] },
  help: { title: "Hỏi đáp và từ khó | Floor Six", about: "Agent, model, token, API là gì, và cách chạy Floor Six trên máy bạn.", next: ["work", "Giao việc cho cả đội"] },
};
export const aboutPage = (page: PageId, lang: Lang): About => (lang === "vi" ? VI : EN)[page];

export const pageWords = (lang: Lang) => (lang === "vi"
  ? { next: "Tiếp theo", learnTitle: "Học thử trong vài phút", learnIntro: "Bảy bài ngắn, mỗi bài chưa tới ba phút. Bấm thử, sai cũng không sao, bài nào cũng trả lời ngay.", back: "Xem", done: "Xong rồi! Kết quả đang chờ bạn.", parts: (done: number, all: number) => `${done}/${all} phần` }
  : { next: "Next", learnTitle: "Learn it in a few minutes", learnIntro: "Seven short lessons, each under three minutes. Press things. Every one answers at once, and a wrong guess costs nothing.", back: "Look", done: "Done! Your result is waiting.", parts: (done: number, all: number) => `${done} of ${all} parts` });
