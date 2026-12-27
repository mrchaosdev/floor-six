import { kindOfAsk } from "./library/match";
import type { Lang } from "./jobs";

const SWAP = /(?:change|swap|replace|đổi|thay|sửa|doi|sua)\s+["“]?(.+?)["”]?\s+(?:to|with|into|for|thành|bằng|sang|thanh|bang)\s+["“]?(.+?)["”]?[.!]?$/iu;
const NUMBER = "\\d+(?:[.,]\\d+)*";
/** The things a request can count, each found the same way in the request and in the change. */
const COUNTED = [
  `${NUMBER}\\s*(?:người|nguoi|khách|khach|people|persons?|guests?|friends)`,
  `${NUMBER}\\s*(?:ngày|ngay|days?)`, `${NUMBER}\\s*(?:tuần|tuan|weeks?)`, `${NUMBER}\\s*(?:tháng|thang|months?)`,
  `[$€£]\\s?${NUMBER}(?:\\s?k)?|${NUMBER}\\s*(?:triệu|trieu|tr|tỷ|ty|nghìn|nghin|ngàn|ngan|k|đồng|dong|đ|vnd|usd|dollars?|euros?)(?:/(?:người|nguoi|person))?`,
].map((one) => new RegExp(`(?<![\\p{L}\\d.,])(?:${one})(?![\\p{L}\\d])`, "giu"));

/**
 * The request with a change worked into it, or null when the change is not about something in it.
 * Every part is made from the request, so changing it there keeps all of them in step.
 */
export function revise(ask: string, change: string): string | null {
  const swap = SWAP.exec(change.trim());
  if (swap) {
    const from = swap[1].trim();
    const at = ask.toLowerCase().indexOf(from.toLowerCase());
    const whole = at >= 0 && !/[\p{L}\d]/u.test(ask[at - 1] ?? "") && !/[\p{L}\d]/u.test(ask[at + from.length] ?? "");
    if (whole) {
      // “20 to 30 guests” leaves the word that was already there.
      const to = /^[\d.,]+$/.test(from) ? /^[\d.,]+/.exec(swap[2])?.[0] ?? swap[2] : swap[2];
      return ask.slice(0, at) + to.trim() + ask.slice(at + from.length);
    }
  }
  let next = ask;
  for (const one of COUNTED) {
    const wanted = change.match(one)?.at(-1);
    if (!wanted) continue;
    const [had] = ask.match(one) ?? [];
    if (had) next = next.replace(had, () => wanted); else next = `${next}, ${wanted}`;
  }
  return next === ask ? null : next;
}

const ASKING = /\?\s*$|^(?:what|how|why|who|when|where|is|are|can|could|do|does)\b|(?:là gì|la gi|là sao|nghĩa là|thế nào|the nao|tại sao|tai sao|vì sao|vi sao|bao nhiêu tiền|được không|duoc khong)\s*[?.!]*$/iu;
/** What the lead answers without any AI behind her. Null when it is a job, or not a question. Never ends in a question herself, or the page waits for a reply. */
export function answerTo(text: string, lang: Lang): string | null {
  if (!ASKING.test(text.trim()) || kindOfAsk(text)) return null;
  const vi = lang === "vi";
  if (/\bkey\b|\bapi\b|free|cost|pay|money|miễn phí|mien phi|tốn|mất tiền|trả tiền|bao nhiêu tiền/iu.test(text)) return vi
    ? "Bản này miễn phí và không cần key. Kết quả là bài mẫu soạn sẵn. Muốn AI làm thật thì chép câu lệnh ở “Mang về dùng” sang một chat AI miễn phí, hoặc nối API của bạn."
    : "This is free and needs no key. The results are prepared examples. For real AI work, copy the prompt under “Take it home” into a free AI chat, or connect your own API.";
  if (/dữ liệu|du lieu|lưu|riêng tư|bảo mật|an toàn|private|privacy|data|stored?|safe/iu.test(text)) return vi
    ? "Ở bản chạy thử, việc bạn gõ nằm lại trong trình duyệt này, không gửi cho ai."
    : "In the demo, what you type stays in this browser and goes to nobody.";
  if (/agent|\bai\b|floor six|trang này|cái này|this (?:page|site|do|work)|\bteam\b|cả đội/iu.test(text)) return vi
    ? "Agent là một AI nhận một phần việc, tự làm từng bước rồi nộp lại. Ở đây có sáu agent: một chia việc, bốn làm, một kiểm tra. Bạn giao thử một việc là thấy ngay."
    : "An agent is an AI that takes one part of a job, works through it step by step and hands it in. There are six here: one splits the job, four do it, one checks it. Give a job and you will see.";
  return vi
    ? "Bản miễn phí chưa trả lời được câu hỏi này. Mình nhận việc để chia cho cả đội, ví dụ “Tổ chức sinh nhật cho 20 người”."
    : "The free version cannot answer that. Give me a job to split up instead, such as “Plan a birthday for 20 people”.";
}
