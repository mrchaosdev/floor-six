import type { Look } from "./looks";
import { named } from "../team/staff";

/** What the work section says that nothing else on the page says already. */
type Workspace = {
  section: string; go: string; need: string; change: string; hint: string; orChange: string; see: string; ready: string;
  office: string; log: string; views: string; team: string; full: string; leave: string;
  free: string; off: string; standby: string; notYet: string; splitting: string; yourYes: string; teamWait: string; handed: string; waitsFor: (who: string) => string;
};

const EN: Workspace = {
  section: "Work", go: "Start working", need: "Say what you need", change: "Change something?", hint: "Type here, or pick a job below", orChange: "Or type above what to change.", see: "See the result", ready: "Your result is ready",
  office: "Office", log: "Log", views: "What to look at", team: "Who is doing what", full: "Fill the screen", leave: "Leave full screen",
  free: "free", off: "day off", standby: "ready", notYet: "not started", splitting: "Splitting the job", yourYes: "needs your yes", teamWait: "team at work", handed: "Result handed over", waitsFor: (who) => `waits for ${who}`,
};

const VI: Workspace = {
  section: "Chỗ làm việc", go: "Vào làm việc", need: "Bạn cần gì?", change: "Cần sửa gì không?", hint: "Gõ, hoặc chọn việc bên dưới", orChange: "Hoặc gõ ở ô phía trên chỗ cần đổi.", see: "Xem kết quả", ready: "Kết quả của bạn đã xong",
  office: "Văn phòng", log: "Nhật ký", views: "Chọn mục xem", team: "Ai đang làm gì", full: "Phóng to toàn màn hình", leave: "Thu nhỏ lại",
  free: "đang rảnh", off: "nghỉ", standby: "sẵn sàng", notYet: "chưa bắt đầu", splitting: "Đang chia việc", yourYes: "chờ bạn duyệt", teamWait: "chờ cả đội", handed: "Đã giao kết quả", waitsFor: (who) => `chờ ${who}`,
};

/** The yard and the night talk to you their own way. */
const FARM: Workspace = { ...VI, section: "Sân nhà", go: "Ra sân sai việc", need: "Ông cần gì ạ?", change: "Ông đổi ý ạ?", hint: "Gõ, hoặc chọn việc dưới ạ", orChange: "Hoặc ông gõ ở ô phía trên chỗ cần sửa.", see: "Xem mâm cuối", ready: "Mâm đã dọn xong", office: "Cái sân", yourYes: "chờ ông gật", teamWait: "chờ chúng nó", off: "về quê" };
const NIGHT: Workspace = { ...VI, section: "Ngoài ruộng", go: "Ra ruộng", need: "Sếp cần gì?", change: "Sếp đổi ý?", orChange: "Hoặc sếp gõ ở ô phía trên chỗ cần sửa.", see: "Xem bản merge", ready: "Bản merge xong rồi", office: "Ruộng", yourYes: "chờ sếp duyệt", off: "đang ngủ", handed: "Đã ship" };

export const workspace = ({ id, lang }: Look): Workspace => named(id === "farm" ? FARM : id === "night" ? NIGHT : lang === "vi" ? VI : EN);
