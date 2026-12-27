import type { Lang } from "../jobs";
import { bare, readFacts, tidy, tongue, type Facts } from "./facts";
import { kindOfAsk, PRODUCT, type LibraryKind } from "./match";

/** One thing the lead wants to know. `say` is what a choice adds to the request, in words you could have typed. */
export type Question = { id: string; ask: string; choices: string[] };
/** What comes back instead of a split: a few questions, or a plain no with what can be done instead. */
export type Back = { ask: string; lang: Lang } & (
  | { kind: "vague"; questions: Question[] }
  /** `near` are jobs that are here. `close` when they are about the same thing, and not just whatever there is. */
  | { kind: "none"; near: string[]; close: boolean; care: string; prompt: string }
);

type Pick = [id: string, vi: [ask: string, ...choices: string[]], en: [ask: string, ...choices: string[]]];
const people = (...n: number[]): Pick => ["people", ["Có mấy người?", ...n.map((it) => `${it} người`)], ["How many people?", ...n.map((it) => `${it} people`)]];
const money = (vi: string[], en: string[]): Pick => ["money", ["Chi khoảng bao nhiêu?", ...vi], ["How much may it cost?", ...en]];
const DAYS: Pick = ["days", ["Đi mấy ngày?", "2 ngày", "3 ngày", "5 ngày"], ["For how long?", "2 days", "4 days", "7 days"]];
const WEEKS: Pick = ["weeks", ["Còn bao lâu nữa?", "4 tuần", "8 tuần", "12 tuần"], ["How long do you have?", "4 weeks", "8 weeks", "12 weeks"]];
const HOURS: Pick = ["hours", ["Mỗi ngày học được bao lâu?", "30 phút mỗi ngày", "1 giờ mỗi ngày", "2 giờ mỗi ngày"], ["How much time a day?", "30 minutes a day", "1 hour a day", "2 hours a day"]];

/** The first one is what the job turns on. While that is known nobody is held up: the rest is assumed, and written down as such. */
const ASKED: Partial<Record<LibraryKind, Pick[]>> = {
  party: [people(10, 20, 40), money(["2 triệu", "5 triệu", "10 triệu"], ["$150", "$300", "$800"])],
  event: [people(15, 30, 60), money(["3 triệu", "10 triệu", "30 triệu"], ["$200", "$800", "$2,000"])],
  trip: [DAYS, people(1, 2, 4), money(["3 triệu", "6 triệu", "12 triệu"], ["$400", "$900", "$2,000"])],
  study: [WEEKS, HOURS],
  budget: [["money", ["Mỗi tháng có bao nhiêu tiền?", "8 triệu", "12 triệu", "20 triệu"], ["How much comes in each month?", "$2,000", "$3,000", "$5,000"]]],
  shop: [money(["20 triệu", "80 triệu", "200 triệu"], ["$2,000", "$10,000", "$40,000"])],
  menu: [people(2, 4, 6)],
  tet: [people(5, 10, 20), money(["2 triệu", "5 triệu", "10 triệu"], ["$100", "$300", "$800"])],
  rent: [["money", ["Mỗi tháng trả được bao nhiêu?", "3 triệu", "6 triệu", "10 triệu"], ["How much a month?", "$600", "$1,200", "$2,000"]]],
  debt: [["money", ["Đang nợ khoảng bao nhiêu?", "10 triệu", "50 triệu", "200 triệu"], ["How much do you owe?", "$1,000", "$5,000", "$20,000"]]],
};
const PRICES: [RegExp, vi: string[], en: string[]][] = [
  [/laptop|may tinh|macbook|computer|camera|may anh|tv|tivi|tu lanh|fridge|refrigerator|may giat|washing|may lanh|dieu hoa/, ["dưới 10 triệu", "dưới 15 triệu", "dưới 25 triệu"], ["under $400", "under $700", "under $1,200"]],
  [/phone|dien thoai|tablet|ipad|may tinh bang|xe dap|bike|bicycle/, ["dưới 5 triệu", "dưới 8 triệu", "dưới 15 triệu"], ["under $200", "under $450", "under $900"]],
  [/tai nghe|headphones?|noi chien|air fryer|may in|printer|vacuum|loc/, ["dưới 1 triệu", "dưới 3 triệu", "dưới 6 triệu"], ["under $50", "under $120", "under $300"]],
];
const known = (f: Facts, id: string) => (id === "people" ? f.people : id === "money" ? f.money : id === "hours" ? f.hours : id === "days" ? f.days ?? f.weeks : f.weeks ?? f.days ?? f.date) !== undefined;

/** Two or three things to press when a request leaves out what the result depends on. */
export function questionsFor(ask: string, lang: Lang): Question[] {
  const kind = kindOfAsk(ask);
  if (!kind) return [];
  const f = readFacts(ask, lang);
  const price = kind === "buy" ? PRICES.find(([words]) => words.test(PRODUCT.exec(f.text)?.[0] ?? "")) : undefined;
  const picks = price ? [money(price[1], price[2])] : ASKED[kind] ?? [];
  if (!picks.length || known(f, picks[0][0])) return [];
  return picks.filter(([id]) => !known(f, id)).map(([id, vi, en]) => { const [said, ...choices] = lang === "vi" ? vi : en; return { id, ask: said, choices }; });
}
/** The request with the answers in it, the way you could have typed it in the first place. */
export function withAnswers(ask: string, answers: string[]): string {
  const [first, ...rest] = ask.split("\n");
  return [[first.trim().replace(/[\s.,;:!?…]+$/, ""), ...answers.filter(Boolean)].join(", "), ...rest].join("\n");
}

/** A job of each kind to try, for whoever asked for something else. */
const TRY: Partial<Record<LibraryKind, [vi: string, en: string]>> = {
  party: ["Tổ chức tiệc cho 10 người, 2 triệu", "Plan a dinner party for 10 people with $150"],
  budget: ["Chia lương 12 triệu cho cả tháng", "Plan my monthly budget of $3,000"],
  study: ["Ôn thi trong 8 tuần", "Study for an exam in 8 weeks"],
  cv: ["Xin việc nhân viên văn phòng", "Find a job as an office assistant"],
  social: ["Lịch đăng Facebook cho tiệm hoa", "A month of Instagram posts for a flower shop"],
  website: ["Làm website cho quán cà phê", "Make a website for a coffee shop"],
  shop: ["Mở quán cà phê nhỏ, vốn 80 triệu", "Open a small coffee shop with $10,000"],
  report: ["Làm bài thuyết trình 10 phút", "Prepare a 10 minute presentation"],
  trip: ["Đi Đà Lạt 3 ngày, 2 người, 4 triệu", "A trip to Rome for 2, 4 days, $900"],
  buy: ["Mua laptop dưới 15 triệu", "Buy a laptop under $700"],
  move: ["Chuyển nhà cuối tháng này", "Move to a new flat"],
};
/** What a request is about, in words that do not make it one of our jobs. Only where the job that is here would really help. */
const NEAR: [RegExp, LibraryKind][] = [
  [/\b(nau (?:an|com|mon|pho|bun|lau|canh|chao)|mon an|cong thuc|recipe|cook(?:ing)?|dinner|lunch|menu|thuc don|cau hon|propos(?:e|al) to|ky niem ngay|anniversary|ra mat (?:nha|gia dinh)|qua tang|gift)\b/, "party"],
  [/\b(dau tu|co phieu|chung khoan|crypto|bitcoin|invest(?:ing|ment)?|stocks?|tra no|vay (?:tien|von|ngan hang|mua)|debt|loan|lam giau|get rich|savings?)\b/, "budget"],
  [/\b(nghi viec|tang luong|thang chuc|quit my job|raise|promotion|career|nghe nghiep|linkedin|doi nghe)\b/, "cv"],
  [/\b(video|quang cao|logo|marketing|ads?|podcast|youtube|vlog|slogan|brand)\b/, "social"],
  [/\b(app|ung dung|phan mem|game|website|web|page|code|lap trinh|bot|software|dang nhap|login|bug)\b/, "website"],
  [/\b(startup|khoi nghiep|cong ty|company|ban hang|sell|business|nhap hang|franchise)\b/, "shop"],
  [/\b(novel|tieu thuyet|bai van|bai luan|luan an|thesis|research|nghien cuu|nghi luan|speech|dien van|bai phat bieu)\b/, "report"],
  [/\b((?:bai|mon|hoc) toan|bai tap|homework|maths?|hoc sinh|day (?:con|be) hoc|language|ngoai ngu|chinese|english)\b/, "study"],
];
const CARE: [RegExp, vi: string, en: string][] = [
  [/\b(dau (?:da day|bao tu|bung|dau|lung|hong|rang|nguc|khop|goi|chan|tay|mat|vai)|benh|(?:uong|mua|don|lieu) thuoc|trieu chung|(?:bi|het) sot|sot cao|mang thai|bac si|giam can|giam \d+ ?(?:kg|can)|tram cam|mat ngu|hurts?|pain|sick|ill|illness|disease|medicine|dose|symptoms?|pregnant|lose \d+ ?(?:kg|pounds|lbs)|weight|depress\w+|diet|doctor|fever|headaches?)\b/, "Chuyện sức khỏe thì hỏi bác sĩ trước, đừng chỉ nghe AI.", "For your health, ask a doctor first. Do not rely on an AI alone."],
  [/\b(khoi kien|kien (?:tung|cong ty|chu nha|chu no|hang xom|ra toa|sep)|ly hon|toa an|luat|hop dong|di chuc|thua ke|sue|suing|lawsuit|lawyer|legal|contract|divorce|court|visa|inheritance)\b/, "Chuyện pháp lý thì nhờ luật sư xem lại trước khi làm gì.", "For legal matters, have a lawyer look before you act."],
  [/\b(dau tu|co phieu|chung khoan|crypto|bitcoin|invest\w*|stocks?|forex)\b/, "Không ai hứa trước được tiền lời. Chỉ dùng số tiền bạn mất được.", "Nobody can promise a profit. Only use money you can afford to lose."],
];

/** A text that makes one ordinary chat work the way the team does, for a job there is nothing prepared for. */
export const freePrompt = (ask: string, lang: Lang) => (lang === "vi" ? `Việc tôi cần: ${ask}

Hãy làm như một đội có trưởng nhóm, người làm và người kiểm tra:
1. Thiếu điều gì làm kết quả khác hẳn thì hỏi tôi tối đa 3 câu, rồi dừng lại chờ. Tôi nói “cứ làm” thì tự chọn và ghi rõ bạn đã giả định gì.
2. Chia việc thành 3 tới 5 phần. Mỗi phần ghi một tiêu chí đếm được hoặc nhìn thấy được.
3. Làm từng phần cho trọn vẹn, không chỉ nói cách làm.
4. Đọc lại từng phần như một người khác chưa từng làm nó: so với tiêu chí, cộng lại mọi con số. Sai thì sửa.
5. Gộp thành một bản dùng được ngay. Cuối cùng liệt kê những chỗ tôi phải tự kiểm tra.

Không bịa số liệu, giá, tên, nguồn hay quy định. Thiếu gì thì ghi [CẦN ĐIỀN: ...]. Viết bằng tiếng Việt.
` : `What I need: ${ask}

Work like a team with a lead, people who make things and someone who checks:
1. If something is missing that would change the result, ask me 3 questions at most, then stop and wait. If I say “go ahead”, choose for me and write down what you assumed.
2. Split the job into 3 to 5 parts. Give each one a goal that can be counted or pointed at.
3. Do every part in full. Do not only explain how it is done.
4. Read each part again as somebody who did not make it: compare it with its goal and add up every number. Fix what is wrong.
5. Put it all together as one version I can use at once. End with a list of what I have to check myself.

Do not make up numbers, prices, names, sources or laws. Write [TO FILL IN: ...] where something is missing.
`);

/** What to say to a request before anybody starts. Null when there is a prepared job that fits it, and it says enough. */
export function askBack(ask: string, lang: Lang): Back | null {
  const spoken = tongue(ask, lang);
  if (kindOfAsk(ask)) {
    const questions = questionsFor(ask, spoken);
    return questions.length ? { kind: "vague", ask, lang: spoken, questions } : null;
  }
  const text = bare(tidy(ask).slice(0, 1200));
  const care = CARE.find(([words]) => words.test(text));
  // Opening a café is no help to somebody who has to see a doctor or a lawyer.
  const kind = care && care !== CARE.at(-1) ? undefined : NEAR.find(([words]) => words.test(text))?.[1];
  const near = (kind ? [kind] : (["party", "budget", "study"] as const)).map((it) => TRY[it]![spoken === "vi" ? 0 : 1]);
  return { kind: "none", ask, lang: spoken, near, close: Boolean(kind), care: care ? care[spoken === "vi" ? 1 : 2] : "", prompt: freePrompt(ask.trim(), spoken) };
}
