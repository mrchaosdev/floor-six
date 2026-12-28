import type { Lang } from "@/team/jobs";

type Words = { team: string; plan: string; name: string; keepTeam: string; keepPlan: string; kept: string; full: (most: number) => string; refused: string; drop: (name: string) => string; send: string; copied: string; byHand: string; sent: (name: string) => string; use: string; later: string; broken: string; before: string; fine: string };
const EN: Words = {
  team: "Your teams", plan: "Your plans", name: "Name", keepTeam: "Keep this team", keepPlan: "Keep this plan", kept: "Kept in this browser.", full: (most) => `There is room for ${most}. Remove one first.`, refused: "This browser did not let us keep it. Send it to yourself as a link instead.", drop: (name) => `Remove ${name}`,
  send: "Send as a link", copied: "Link copied. The team is inside the link, nothing is uploaded.", byHand: "The browser did not allow copying. Take the link from here:",
  sent: (name) => `Somebody sent you a team: ${name}`, use: "Use this team", later: "No, thanks", broken: "This link is not complete. Ask for it to be sent again.", before: "Back to the team before",
  fine: "This plan can run. Change it as you like, then send it to the floor and see how it goes.",
};
const VI: Words = {
  team: "Đội đã lưu", plan: "Kế hoạch đã lưu", name: "Tên", keepTeam: "Lưu đội này", keepPlan: "Lưu kế hoạch này", kept: "Đã lưu trong trình duyệt này.", full: (most) => `Chỉ có chỗ cho ${most} cái. Bạn xóa bớt một cái trước nhé.`, refused: "Trình duyệt không cho lưu. Bạn gửi link cho chính mình để giữ lại nhé.", drop: (name) => `Xóa ${name}`,
  send: "Gửi bằng link", copied: "Đã chép link. Đội nằm ngay trong link, không tải lên đâu cả.", byHand: "Trình duyệt không cho chép. Bạn lấy link ở đây:",
  sent: (name) => `Có người gửi bạn một đội: ${name}`, use: "Dùng đội này", later: "Thôi", broken: "Link này bị thiếu một đoạn. Bạn nhờ người gửi gửi lại nhé.", before: "Về đội lúc trước",
  fine: "Kế hoạch này chạy được rồi. Đổi theo ý bạn, rồi cho cả đội chạy thử xem sao.",
};
export const shelf = (lang: Lang) => (lang === "vi" ? VI : EN);
