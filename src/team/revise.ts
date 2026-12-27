import { kindOfAsk } from "./library/match";
import type { Lang } from "./jobs";

const SWAP = /(?:change|swap|replace|đổi|thay|sửa|doi|sua)\s+["“]?(.+?)["”]?\s+(?:to|with|into|for|thành|bằng|sang|thanh|bang)\s+["“]?(.+?)["”]?[.!]?$/iu;
const NUMBER = "\\d+(?:[.,]\\d+)*";
/** The things a request can count, each found the same way in the request and in the change. */
const COUNTED = [
  `${NUMBER}\\s*(?:người|nguoi|khách|khach|people|persons?|guests?|friends)`,
  `${NUMBER}\\s*(?:ngày|ngay|days?)`, `${NUMBER}\\s*(?:tuần|tuan|weeks?)`, `${NUMBER}\\s*(?:tháng|thang|months?)`,
  `[$€£]\\s?${NUMBER}(?:\\s?k)?|${NUMBER}\\s*(?:triệu|trieu|tr|tỷ|ty|nghìn|nghin|ngàn|ngan|k|đồng|dong|đ|vnd|usd|dollars?|euros?)`,
];
const LIMITS = ["(?<![\\p{L}\\d.,])", "(?![\\p{L}\\d])"];
const END = "(?:\\s*(?:nữa|thôi|nhé|nha|đi|ạ|nua|thoi|nhe|more|instead|only|please))*\\s*[.!]*$";
/** “up to 30”, “only 30”, or nothing but “30”. */
const TOTAL = "^(?:(?:tăng|giảm|nâng|hạ|đổi|sửa|thay|tang|giam|doi|sua|change|raise|lower|increase|reduce|set|make)(?=\\s)[^\\d]{0,30}?\\s(?:lên|xuống|còn|thành|sang|là|len|xuong|con|thanh|to|it)\\s+|(?:chỉ|còn|chỉ còn|chi|con|only|just|make it|khoảng|tầm)\\s+)?";
const MORE = "^(?:[^\\d\\s]+\\s+){0,2}?(?:thêm|tăng|cộng|them|tang|cong|add|plus|raise|increase)(?=\\s)\\s+(?:by\\s+|another\\s+)?";
const LESS = "^(?:[^\\d\\s]+\\s+){0,2}?(?:bớt|giảm|trừ|bot|giam|tru|remove|minus|cut|reduce|lower)(?=\\s)\\s+(?:by\\s+)?";
const parse = (number: string) => (/^\d{1,3}([.,]\d{3})+$/.test(number) ? Number(number.replace(/[.,]/g, "")) : Number(number.replace(",", ".")));
const unit = (text: string) => text.replace(new RegExp(NUMBER), "").replace(/\s/g, "").toLowerCase();

export type Swap = { from: string; to: string };
/** “Change 20 to 30 guests”. The unit is left out when only the number was named, because it is already there. */
export function swapOf(text: string): Swap | null {
  const hit = SWAP.exec(text.trim());
  if (!hit) return null;
  const from = hit[1].trim();
  const to = hit[2].trim();
  return { from, to: /^[\d.,]+$/.test(from) ? /^\d[\d.,]*/.exec(to)?.[0] ?? to : to };
}
/** Puts one word or number for another everywhere, whole words only. Null when it is not there. */
export function swapIn(text: string, { from, to }: Swap): string | null {
  const words = new RegExp(`(?<![\\p{L}\\d]|\\d[.,])${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d]|[.,]\\d)`, "giu");
  const next = text.replace(words, (old) => (/^\p{Lu}/u.test(old) ? to.charAt(0).toUpperCase() + to.slice(1) : to));
  return next === text ? null : next;
}

/**
 * What a change does to the request, or null when it is not surely about something in it.
 * Every part is made from the request, so changing it there keeps all of them in step.
 */
export function revise(ask: string, change: string): { ask: string; swap: Swap | null } | null {
  const text = change.trim();
  const swap = swapOf(text);
  if (swap) {
    const next = swapIn(ask, swap);
    if (next) return { ask: next, swap };
  }
  for (const one of COUNTED) {
    const thing = `${LIMITS[0]}(${one})${LIMITS[1]}`;
    const money = one === COUNTED.at(-1);
    const read = (start: string) => new RegExp(start + thing + END, "iu").exec(text)?.[1];
    const had = new RegExp(thing, "iu").exec(ask)?.[1];
    const add = read(MORE);
    const step = add ?? read(LESS);
    let wanted = step ? undefined : read(TOTAL);
    if (step) {
      if (!had || (money && unit(had) !== unit(step))) return null;
      const [now, by] = [had, step].map((it) => parse(new RegExp(NUMBER).exec(it)![0]));
      const sum = Math.round((add ? now + by : now - by) * 100) / 100;
      if (!(sum > 0)) return null;
      wanted = had.replace(new RegExp(NUMBER), /\d,\d{1,2}(?!\d)/.test(had + step) ? String(sum).replace(".", ",") : String(sum));
    }
    if (!wanted || wanted === had) continue;
    // The words that were there stay: 20 “người” become 30 “người”, however you said it.
    const to = had && !money ? had.replace(new RegExp(NUMBER), new RegExp(NUMBER).exec(wanted)![0]) : wanted;
    return had ? { ask: ask.replace(had, () => to), swap: { from: had, to } } : { ask: ask.replace(/(\n|$)/, (end) => `, ${wanted}${end}`), swap: null };
  }
  return null;
}

/** Someone asking for a piece of work, whatever it is about. */
const WORK = /^(?:viết|tìm|nấu|lập|làm|soạn|tạo|lên|tổ chức|thiết kế|dịch|học|mua|chọn|chuẩn bị|dọn|sắp xếp|vẽ|tính|viet|tim|nau|lap|soan|tao|to chuc|thiet ke|dich|mua|chuan bi|write|find|plan|create|build|design|cook|organi[sz]e|prepare|draw|draft|translate|choose|buy|learn|clean|make an?|do an?|help me)(?![\p{L}])/iu;
const polite = (text: string) => text.trim().replace(/^(?:(?:can|could|would|will) you (?:please )?|please |(?:bạn|ban|em|anh|chị) (?:có thể |hãy )?|hãy |giúp (?:mình|tôi|em) |nhờ (?:bạn |em )?|(?:tôi|mình|em) (?:muốn|cần) |i (?:want|need) (?:you )?to )/iu, "");
export const isWork = (text: string) => { const it = polite(text); return WORK.test(it) && it.split(/\s+/).length > 2; };

const ASKING = /\?\s*$|^(?:what|how|why|who|when|where|is|are|can|could|does|do (?:i|you|they|we))\b|(?:là gì|la gi|là sao|nghĩa là|thế nào|the nao|tại sao|tai sao|vì sao|vi sao|bao nhiêu tiền|được không|duoc khong)\s*[?.!]*$/iu;
/** What the lead answers without any AI behind her. Null when it is a job, or not a question. Never ends in a question herself, or the page waits for a reply. */
export function answerTo(text: string, lang: Lang): string | null {
  if (!ASKING.test(text.trim()) || kindOfAsk(text) || isWork(text)) return null;
  const vi = lang === "vi";
  if (/\bkey\b|\bapi\b|free|cost|pay|money|miễn phí|mien phi|tốn tiền|mất tiền|mất phí|trả tiền/iu.test(text)) return vi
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
