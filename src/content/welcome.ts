import type { Lang } from "../team/jobs";

type Words = { name: string; steps: [string, string, string, string, string]; next: string; done: string; skip: string };
const EN: Words = {
  name: "First time here", next: "Next", done: "Got it", skip: "Skip the guide",
  steps: ["Type what you need here, then press the button. Or pick an example.", "See who does what. If it looks right, press this.", "The team is at work. Want something changed? Type it here.", "Here is your result. The strip on top says if it is a sample.", "Press this to print it, copy it or put in your own facts."],
};
const VI: Words = {
  name: "Lần đầu tới đây", next: "Tiếp", done: "Hiểu rồi", skip: "Bỏ qua hướng dẫn",
  steps: ["Gõ việc bạn cần vào đây rồi bấm nút. Hoặc chọn một việc mẫu.", "Xem ai làm phần nào. Thấy ổn thì bấm nút này.", "Cả đội đang làm. Muốn đổi gì thì gõ vào đây.", "Đây là kết quả. Dải trên cùng cho biết đây là bản mẫu hay AI viết.", "Bấm đây để in, chép hoặc điền thông tin của bạn."],
};
export const welcomeWords = (lang: Lang) => (lang === "vi" ? VI : EN);
