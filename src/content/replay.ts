import type { Lang } from "@/team/jobs";

const EN = {
  tab: "Watch again", why: "Go back to any moment", time: "Moment", play: "Play", pause: "Pause", back: "Sent back before", next: "Next time sent back", none: "Nothing was sent back in this job.",
  nothing: "Not there yet", version: (n: number) => `version ${n}`, sent: "Sent back:", log: "What was just done", people: "Who was busy", idle: "free",
  at: (time: string, all: string) => `${time} of ${all}`,
};
const VI: typeof EN = {
  tab: "Xem lại", why: "Quay về lúc nào cũng được", time: "Thời điểm", play: "Chạy", pause: "Dừng", back: "Lần bị trả lại trước", next: "Lần bị trả lại sau", none: "Việc này không có phần nào bị trả lại.",
  nothing: "Chưa có gì", version: (n) => `bản ${n}`, sent: "Bị trả lại:", log: "Vừa làm gì", people: "Ai đang bận", idle: "rảnh",
  at: (time, all) => `${time} trên ${all}`,
};
export const replayWords = (lang: Lang) => (lang === "vi" ? VI : EN);
