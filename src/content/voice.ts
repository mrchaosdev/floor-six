import type { Lang } from "@/team/jobs";

type Words = { speak: string; stop: string; hearing: string; away: string; errors: { blocked: string; silent: string; line: string; other: string } };
const EN: Words = {
  speak: "Say it instead of typing", stop: "Stop listening", hearing: "Listening. Nothing is sent until you press the button.",
  away: "Your browser turns speech into words. Chrome and Edge do that on the servers of Google and Microsoft.",
  errors: { blocked: "The microphone is blocked. Allow it in the address bar, then press again.", silent: "Nothing was heard. Press again and speak closer.", line: "Speech needs the internet, and the browser could not reach it.", other: "This browser cannot listen right now. Please type." },
};
const VI: Words = {
  speak: "Nói thay vì gõ", stop: "Thôi nghe", hearing: "Đang nghe. Chưa gửi gì cho tới khi bạn bấm nút.",
  away: "Trình duyệt đổi tiếng nói thành chữ. Chrome và Edge làm việc này trên máy chủ của Google và Microsoft.",
  errors: { blocked: "Micro đang bị chặn. Cho phép ở thanh địa chỉ rồi bấm lại.", silent: "Chưa nghe thấy gì. Bấm lại và nói gần hơn nhé.", line: "Nghe tiếng nói cần có mạng, mà trình duyệt chưa nối được.", other: "Trình duyệt này chưa nghe được. Bạn gõ giúp nhé." },
};
export const voiceWords = (lang: Lang) => (lang === "vi" ? VI : EN);
