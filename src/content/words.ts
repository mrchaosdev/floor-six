import type { Lang } from "../team/jobs";
import { mentioned, type Maker, type Role, type Tier } from "../team/staff";

/** No accents needed: “sao roi” counts too. */
export const langOf = (text: string): Lang =>
  /[ăâđêôơưàảãạáằẳẵặắầẩẫậấèẻẽẹéềểễệếìỉĩịíòỏõọóồổỗộốờởỡợớùủũụúừửữựứỳỷỹỵý]/i.test(text) || /\b(cho minh|giup|lam sao|sao roi|toi dau|xong chua|dung lai|chay di|chay luon|tiet kiem|khong|duoc roi|nguoi|ngay|trieu|sinh nhat|to chuc|ke hoach|chuyen nha|don nha|du lich|di choi|khai truong|mo (?:quan|tiem|shop)|chi tieu|on thi|xin viec|viet (?:bai|cv|thu|email)|lam (?:bai|web|poster|bao cao)|dang bai|bao cao|mua (?:dien thoai|laptop|xe|may))\b/i.test(text) ? "vi" : "en";

/** Everything the lead says, in the language she was spoken to: `en/words.ts` and `vi/words.ts`. A look may say some of it its own way. */
export type Words = {
  renamed: (old: string, name: string) => string; taken: (name: string) => string; noKey: (maker: string) => string;
  start: string; unchecked: string; go: string; merging: string; nothing: string; keep: string; fine: string; stopped: string; hello: string; me: string; splitting: string; cannot: string; later: string; onward: (done: number, all: number) => string; anew: (ask: string) => string;
  gives: (who: string, file: string) => string; off: (who: string, to: string | null) => string; back: (file: string, note: string, who: string | null) => string; board: (n: number) => string; ready: (left: number) => string;
  models: (tier: string) => string; raised: (who: string, tier: string) => string; stuck: (file: string) => string;
  strike: string; treated: string;
  passed: (who: string | null, file: string) => string; already: (who: string, off: boolean) => string;
  joins: (who: string) => string; leaves: (who: string) => string;
  goes: (who: string, again: boolean) => string; comes: (who: string, again: boolean) => string;
  report: (done: number, all: number, busy: string[], waits: [string, string][]) => string; failed: (reason: string) => string;
  again: (reason: string) => string; trying: string; waiting: string; resumed: string; retrying: string;
  stepsIn: (from: string, to: string) => string; smaller: (from: string, to: string) => string; held: (who: string | null, reason: string, auto: boolean) => string;
};

/** Short messages that mean the same thing whatever the job is. */
export function intentOf(text: string): "yes" | "no" | "stop" | "hello" | "status" | "off" | "back" | null {
  const t = text.trim().toLowerCase().replace(/[.!…]+$/, "");
  if (/^(y|yes|ok|okay|sure|go|run|run it|start|yes,? run it|chạy|chạy đi|chạy luôn|làm đi|làm luôn|duyệt|ừ|ừm|được|gật|gật đầu|ừ làm đi|được rồi|duoc roi|đồng ý|ok chạy đi|ok làm đi)$/.test(t)) return "yes";
  if (/^(n|no|not yet|wait|chưa|khoan|không|khong|từ từ)$/.test(t)) return "no";
  if (/^(stop|cancel|never ?mind|dừng|dừng lại|dung lai|thôi|hủy|huỷ)$/.test(t)) return "stop";
  if (/^(hi|hello|hey|morning|good morning|thanks|thank you|help|chào|xin chào|chào bạn|cảm ơn|cám ơn|giúp)$/.test(t)) return "hello";
  if (/^(status|how('s| is| are)?( it| things| we| they)?( going| doing)?|are you done|done yet|who is (busy|waiting|working))\??$/.test(t) || /(sao rồi|sao roi|đến đâu|tới đâu|toi dau|xong chưa|xong chua|ai đang)/.test(t)) return "status";
  if (/\b(day off|go home|home|is off|off)\b/.test(t) || /nghỉ/.test(t)) return "off";
  if (/\b(back|come in)\b/.test(t) || /(làm lại|quay lại|đi làm)/.test(t)) return "back";
  return null;
}

/** Go on with whatever is stuck. */
export const retries = (text: string) => /^(retry|try again|go on|continue|resume|thử lại|thu lai|thử lại đi|chạy tiếp|chay tiep|làm tiếp|lam tiep|tiếp|tiếp tục|tiep tuc)[.! ]*$/i.test(text.trim());

/** “All opus”, “dùng toàn haiku”, “tiết kiệm”: one model for everybody. */
export function tierOf(text: string): Tier | null {
  const t = text.toLowerCase();
  if (/^(save money|cheap|cheaper|tiết kiệm|tiet kiem)( .{0,12})?[.!]?$/.test(t)) return "haiku";
  const named = /\b(haiku|sonnet|opus)\b/.exec(t)?.[1] as Tier | undefined;
  return named && /\b(all|everyone|everybody|only)\b|toàn|tất cả|cả team|hết/.test(t) ? named : null;
}
/** “All gpt”, “dùng toàn gemini”: one maker for everybody. A single model from that maker counts too. */
export function makerIn(text: string): Maker | null {
  const t = text.toLowerCase();
  if (!/^(use|switch|only|all|everyone|everybody|dùng|cho|chuyển|đổi|toàn|cả|tất cả)(?!\p{L})/u.test(t) || !/\b(all|everyone|everybody|only)\b|toàn|tất cả|cả team|hết/.test(t) || t.split(/\s+/).length > 7) return null;
  if (/\bdeepseek\b/.test(t)) return "deepseek";
  if (/\b(glm|z\.ai)(?![a-z])/.test(t)) return "glm";
  if (/\b(ollama|all other)\b|hãng khác/.test(t)) return "other";
  return /\b(gpt|openai)\b/.test(t) ? "gpt" : /\bgemini\b/.test(t) ? "gemini" : /\b(claude|haiku|sonnet|opus)\b/.test(t) ? "claude" : null;
}
/** Said in the request itself: no need to show the board first. */
export const skipsBoard = (text: string) => /\b(just run it|run it now|chay luon)\b|chạy luôn/i.test(text);
/** “Rename Tí to Scout”, “đổi tên Tí thành Claude”. Only when it starts with exactly somebody’s name; anything else is about the work. */
export function renameOf(text: string): { id: Role; name: string } | null {
  const [, old, name] = /^\s*(?:rename|call|đổi tên|doi ten|đổi|gọi)\s+(.+?)\s+(?:to|as|thành|thanh|sang|là)\s+["“]?(.+?)["”]?[.!]?\s*$/iu.exec(text) ?? [];
  const who = old && mentioned(old).find((item) => item.name.toLowerCase() === old.normalize("NFC").toLowerCase());
  return who ? { id: who.id, name } : null;
}
