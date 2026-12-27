import type { Lang } from "../team/jobs";
import { mentioned, type Maker, type Role, type Tier } from "../team/staff";

/** No accents needed: “sao roi” counts too. */
export const langOf = (text: string): Lang =>
  /[ăâđêôơưàảãạáằẳẵặắầẩẫậấèẻẽẹéềểễệếìỉĩịíòỏõọóồổỗộốờởỡợớùủũụúừửữựứỳỷỹỵý]/i.test(text) || /\b(cho minh|giup|lam sao|sao roi|toi dau|xong chua|dung lai|chay di|chay luon|tiet kiem|khong|duoc roi|nguoi|ngay|trieu|sinh nhat|to chuc|ke hoach|chuyen nha|don nha|du lich|di choi|khai truong|mo (?:quan|tiem|shop)|chi tieu|on thi|xin viec|viet (?:bai|cv|thu|email)|lam (?:bai|web|poster|bao cao)|dang bai|bao cao|mua (?:dien thoai|laptop|xe|may))\b/i.test(text) ? "vi" : "en";

const list = (names: string[], and: string) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} ${and} ${names.at(-1)}` : names[0]);
const low = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Everything the lead says, in the language she was spoken to. */
export const WORDS: Record<Lang, Words> = {
  en: {
    start: "On it. Making the task board.",
    off: (who: string, to: string | null) => (to ? `${who} is off, so ${to} takes that part.` : `${who} is off and nobody is left, so I do that part myself.`),
    unchecked: `{review} is off, so nobody checks it today.`,
    back: (file: string, note: string, who: string | null) => `{review} sent back ${file}: ${low(note).replace(/\.$/, "")}. ${who ? `${who} is` : "I am"} fixing it.`,
    board: (n: number) => (n > 1 ? "Nobody starts until you say yes. You can change the models on the board." : "This is small enough for one of us. Shall we start?"),
    go: "Go. I will bring you the result.",
    merging: "Everything is in. I am putting it together.",
    ready: (left: number) => `Here it is, all in one piece.${left ? ` ${left === 1 ? "One thing needs" : `${left} things need`} your eye, listed in the result.` : ""}`,
    models: (tier: string) => `Everyone works with ${tier} now, as far as my own model allows.`,
    raised: (who: string, tier: string) => `Sent back twice, so ${who} gets ${tier} for this one.`,
    stuck: (file: string) => `${file} came back three times. I leave it as it is and put it on your list.`,
    passed: (who: string | null, file: string) => (who ? `I told ${who}. The others carry on.` : `I will change ${file} myself.`),
    strike: "They sat down. A treat might help.",
    treated: "Everybody is back to work.",
    nothing: "Nothing is waiting for a yes.",
    keep: "Fine. Tell me what should be different, or change it on the board.",
    fine: "Fine.",
    stopped: "Stopped. Everyone is back at their desk.",
    hello: "Give me a job in one line. While we work you can ask how it is going, change something, or give someone the day off.",
    me: "Me? I have never had a day off.",
    already: (who: string, off: boolean) => `${who} is already ${off ? "off" : "in"}.`,
    goes: (who: string, again: boolean) => `${who} has the day off.${again ? " I make a new board without them." : ""}`,
    comes: (who: string, again: boolean) => `${who} is back.${again ? " I make a new board." : ""}`,
    renamed: (old, name) => `${old} goes by ${name} from now on.`,
    taken: (name) => `We already have a ${name}. Pick another name.`,
    splitting: "One second, I am still splitting it up.",
    later: "Noted, and it goes into the prompt under “Take it home”. If you meant a new job, press “Cancel job” first and give it again.",
    onward: (done, all) => (done ? `${done} of ${all} parts were done before the page closed. We carry on with the rest.` : "We pick it up where we left it."),
    anew: (ask: string) => `Changed. Every part starts again from: ${ask}`,
    cannot: "Noted. The free version cannot write that itself, so I put it in the prompt under “Take it home” for another AI to do. Here I can change numbers, a colour or one word.",
    report: (done: number, all: number, busy: string[], waits: [string, string][]) =>
      `${done} of ${all} parts are done. ${busy.length ? `${list(busy, "and")} ${busy.length > 1 ? "are" : "is"} working.` : ""} ${waits.map(([who, on]) => `${who} is waiting for ${on}.`).join(" ")}`.trim(),
    failed: (reason: string) => `Something broke and I stopped the job: ${reason}`,
    again: (reason) => `${reason} Trying again.`, trying: "Trying again", waiting: "Waiting to try again", resumed: "going again",
    stepsIn: (from, to) => `${from} is out for now, so ${to} takes over.`,
    held: (who, reason, auto) => `${who ? `${who} is` : "I am"} stuck: ${reason} The rest carries on and nothing finished is lost. ${auto ? "I keep trying." : "I need you for this one."}`,
    retrying: "Trying again now.",
  },
  vi: {
    start: "Nhận việc. Để mình lên bảng task.",
    off: (who, to) => (to ? `${who} nghỉ nên ${to} làm phần đó.` : `${who} nghỉ mà không còn ai, nên phần đó mình tự làm.`),
    unchecked: `{review} nghỉ nên hôm nay không ai soát lại.`,
    back: (file, note, who) => `{review} trả lại ${file}: “${note}”. ${who ?? "Mình"} đang sửa.`,
    board: (n) => (n > 1 ? "Bạn duyệt thì mọi người mới bắt đầu. Đổi model ngay trên bảng cũng được." : "Việc này nhỏ, một người làm là đủ. Làm luôn nhé?"),
    go: "Chạy. Xong mình mang kết quả tới.",
    merging: "Đủ các phần rồi. Mình đang gộp lại.",
    ready: (left) => `Xong rồi, gộp thành một bản.${left ? ` Có ${left} chỗ cần bạn xem lại, mình để ngay trên đầu.` : ""}`,
    models: (tier) => `Từ giờ cả team dùng ${tier}, không vượt model của mình.`,
    raised: (who, tier) => `Bị trả hai lần rồi, nên việc này ${who} được dùng ${tier}.`,
    stuck: (file) => `${file} bị trả ba lần. Mình để nguyên và ghi vào danh sách cho bạn xem.`,
    passed: (who, file) => (who ? `Mình báo ${who} rồi. Những người khác vẫn làm tiếp.` : `Mình tự sửa ${file}.`),
    strike: "Mọi người ngồi xuống hết rồi.",
    treated: "Mọi người làm tiếp rồi.",
    nothing: "Không có gì đang chờ duyệt.",
    keep: "Được. Bạn muốn đổi gì thì nói mình, hoặc đổi thẳng trên bảng.",
    fine: "Được.",
    stopped: "Dừng rồi. Mọi người về bàn.",
    hello: "Bạn giao việc bằng một câu là được. Lúc đang làm, bạn có thể hỏi tới đâu rồi, bảo sửa gì đó, hoặc cho ai đó nghỉ.",
    me: "Mình á? Mình chưa nghỉ ngày nào.",
    already: (who, off) => `${who} ${off ? "đang nghỉ rồi" : "đang ở đây rồi"}.`,
    goes: (who, again) => `${who} nghỉ hôm nay.${again ? " Mình lên lại bảng, thiếu một người." : ""}`,
    comes: (who, again) => `${who} đi làm lại rồi.${again ? " Mình lên lại bảng nhé." : ""}`,
    renamed: (old, name) => `Từ giờ ${old} tên là ${name}.`,
    taken: (name) => `Có người tên ${name} rồi, chọn tên khác nhé.`,
    splitting: "Chờ chút, mình đang chia việc.",
    later: "Cả đội đang dở việc này nên mình ghi ý đó vào câu lệnh ở “Mang về dùng”. Nếu là việc mới thì bấm “Bỏ việc này” rồi giao lại nhé.",
    onward: (done, all) => (done ? `Trước lúc trang đóng đã xong ${done}/${all} phần. Cả đội làm tiếp phần còn lại.` : "Cả đội làm tiếp từ chỗ đang dở."),
    anew: (ask: string) => `Mình sửa lại rồi. Phần nào cũng làm lại theo: ${ask}`,
    cannot: "Mình ghi lại rồi. Bản miễn phí chưa tự viết thêm được, nên ý này nằm sẵn trong câu lệnh ở “Mang về dùng” để AI khác làm. Ở đây mình đổi được con số, màu hoặc một từ.",
    report: (done, all, busy, waits) =>
      `Xong ${done}/${all} phần. ${busy.length ? `${list(busy, "và")} đang làm.` : ""} ${waits.map(([who, on]) => `${who} đang chờ ${on.replace(" and ", " và ")}.`).join(" ")}`.trim(),
    failed: (reason) => `Có lỗi nên mình dừng việc: ${reason}`,
    again: (reason) => `${reason} Đang thử lại.`, trying: "Đang thử lại", waiting: "Chờ thử lại", resumed: "chạy tiếp được rồi",
    stepsIn: (from, to) => `${from} đang không chạy được, nên ${to} làm thay.`,
    held: (who, reason, auto) => `Phần của ${who ?? "mình"} đang kẹt: ${reason} Các phần khác vẫn làm tiếp, phần đã xong vẫn còn. ${auto ? "Mình sẽ tự thử lại." : "Chỗ này cần bạn giúp."}`,
    retrying: "Đang thử lại ngay.",
  },
};

export type Words = {
  renamed: (old: string, name: string) => string; taken: (name: string) => string;
  start: string; unchecked: string; go: string; merging: string; nothing: string; keep: string; fine: string; stopped: string; hello: string; me: string; splitting: string; cannot: string; later: string; onward: (done: number, all: number) => string; anew: (ask: string) => string;
  off: (who: string, to: string | null) => string; back: (file: string, note: string, who: string | null) => string; board: (n: number) => string; ready: (left: number) => string;
  models: (tier: string) => string; raised: (who: string, tier: string) => string; stuck: (file: string) => string;
  strike: string; treated: string;
  passed: (who: string | null, file: string) => string; already: (who: string, off: boolean) => string;
  goes: (who: string, again: boolean) => string; comes: (who: string, again: boolean) => string;
  report: (done: number, all: number, busy: string[], waits: [string, string][]) => string; failed: (reason: string) => string;
  again: (reason: string) => string; trying: string; waiting: string; resumed: string; retrying: string;
  stepsIn: (from: string, to: string) => string; held: (who: string | null, reason: string, auto: boolean) => string;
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
