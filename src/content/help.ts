import type { Lang } from "@/team/jobs";
import { TERMS } from "./dev-terms";

type Help = { words: string; wordsIntro: string; list: [word: string, meaning: string][]; own: string; ownIntro: string; steps: [what: string, command?: string][]; copy: string; copied: string; copyFailed: string };

const EN: Help = {
  words: "Words you will meet", wordsIntro: "You do not need them to give a job. They help when you read the details.",
  list: [
    ["Agent", "An AI with one task, that works on it step by step. Each person in the room is one."],
    ["Model", "The AI behind an agent. Big models think better, small ones are cheaper and faster."],
    ["Prompt", "What you write to an AI. Say what you need, for whom, and when it is good enough."],
    ["Token", "A piece of a word. Makers count what an AI reads and writes in tokens, and charge for them."],
    ["API", "A door through which one program uses another. Here it lets this page use a real AI."],
    ["Key", "Your password for an API. Whoever has it spends your money, so never send it to anyone."],
    ...Object.values(TERMS.en),
  ],
  own: "Run it on your own computer", ownIntro: "Needed only for real AI. The free version works right here.",
  steps: [["Install Node 22 or newer from nodejs.org."], ["Get the project.", "git clone https://github.com/mrchaosdev/floor-six"], ["Install and start it.", "cd floor-six && npm install && npm run dev"], ["Open the address it shows, then connect your key there."]],
  copy: "Copy", copied: "Copied.", copyFailed: "Could not copy. Select the text instead.",
};
const VI: Help = {
  words: "Mấy từ hay gặp", wordsIntro: "Không cần biết vẫn giao việc được. Biết thì đọc phần chi tiết dễ hơn.",
  list: [
    ["Agent", "Một AI nhận một việc rồi tự làm từng bước. Mỗi người trong phòng là một agent."],
    ["Model", "Bộ não AI đứng sau một agent. Model lớn nghĩ kỹ hơn, model nhỏ rẻ và nhanh hơn."],
    ["Prompt", "Lời bạn viết cho AI. Nên nói rõ cần gì, cho ai, thế nào là đạt."],
    ["Token", "Một mẩu chữ. Các hãng đếm số token AI đọc và viết để tính tiền."],
    ["API", "Cánh cửa để chương trình này dùng chương trình khác. Ở đây là để trang này dùng AI thật."],
    ["Key", "Mật khẩu của bạn khi dùng API. Ai có key là tiêu được tiền của bạn, nên đừng gửi cho ai."],
    ...Object.values(TERMS.vi),
  ],
  own: "Chạy trên máy của bạn", ownIntro: "Chỉ cần khi muốn dùng AI thật. Bản miễn phí dùng ngay tại đây được.",
  steps: [["Cài Node 22 trở lên, tải ở nodejs.org."], ["Tải dự án về.", "git clone https://github.com/mrchaosdev/floor-six"], ["Cài rồi chạy.", "cd floor-six && npm install && npm run dev"], ["Mở địa chỉ hiện ra, rồi nối key ở đó."]],
  copy: "Chép", copied: "Đã chép.", copyFailed: "Chưa chép được. Bạn bôi đen rồi chép giúp nhé.",
};
export const help = (lang: Lang) => (lang === "vi" ? VI : EN);
