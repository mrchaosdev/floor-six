import type { Final, Job, Lang, Scripted, Task } from "./jobs";
import type { Output } from "./outputs";
import type { Kind } from "./staff";
import { plain, readFacts, short } from "./library/facts";

/** A plan you made yourself. */
export type OwnType = "text" | "table" | "poster" | "page";
/** Links store the place in these two lists, so only add at the end. */
export const TYPES: OwnType[] = ["text", "table", "poster", "page"];
export const KINDS: Kind[] = ["gather", "analyse", "make"];
/** Nothing anybody can count or point at. */
export const isVague = (goal: string) => VAGUE.test(goal.trim());
export type OwnPart = { id: string; title: string; goal: string; kind: Kind; type: OwnType; needs: string[] };
export type OwnPlan = { ask: string; parts: OwnPart[] };
export const OWN_LIMIT = 5;

const EXTENSION: Record<OwnType, string> = { text: "md", table: "csv", poster: "svg", page: "html" };
const slug = (title: string) => title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 18).replace(/-$/, "");

export function toJob({ ask, parts }: OwnPlan, lang: Lang): Job {
  let makers = 0;
  const used = new Set<string>();
  const tasks = parts.map((part): Task => {
    const base = slug(part.title) || "part";
    let file = `${base}.${EXTENSION[part.type]}`;
    for (let n = 2; used.has(file); n++) file = `${base}-${n}.${EXTENSION[part.type]}`;
    used.add(file);
    const title = part.title.trim();
    return { id: part.id, who: part.kind === "make" ? (makers++ % 2 ? "make2" : "make1") : part.kind, title, goal: part.goal.trim(), doing: title, file, type: part.type, needs: part.needs, brief: title };
  });
  return { ask: ask.trim(), lang, tasks, assumed: [], plan: lang === "vi" ? "Mình làm đúng theo kế hoạch của bạn." : "I follow your plan as it is." };
}

const BLANK = "…";
/** Words in a title or goal that ask for a column of their own. */
const COLUMNS: [RegExp, string, string][] = [
  [/\b(ten|names?|khach|guests?)\b/, "Tên", "Name"], [/\b(kieng|di ung|cannot eat|can.t eat|allerg\w+|diet)\b/, "Kiêng gì", "Cannot eat"],
  [/\b(?<!danh )gia\b(?! (?:dinh|tri))|\b(prices?|costs?|chi phi|tien|thue|money)\b/, "Số tiền", "Price"], [/\b(dien tich|size|area|square)\b/, "Diện tích", "Size"],
  [/\b(dia chi|o dau|address|where|places?)\b/, "Ở đâu", "Where"], [/\b(dien thoai|phone|lien he|contacts?)\b/, "Liên hệ", "Contact"],
  [/\b(ngay|khi nao|date|days?|when|deadline|han)\b/, "Ngày", "Date"], [/\b(gio|hours?|time)\b/, "Giờ", "Time"], [/\b(ai lam|ai lo|nguoi lo|phu trach|owner|who)\b/, "Ai lo", "Who"],
  [/\b(so luong|bao nhieu|quantity|amounts?|how many)\b/, "Số lượng", "How many"], [/\b(ly do|vi sao|reasons?|why)\b/, "Vì sao", "Why"], [/\b(nguon|sources?)\b/, "Nguồn", "Source"],
];
/** A goal the checker could really use, for each kind of paper. */
export const better = (type: OwnType, vi: boolean) => ({
  text: vi ? "Dưới một trang, câu đầu trả lời thẳng câu hỏi" : "Under one page, the first sentence gives the answer",
  table: vi ? "Đủ 5 dòng, không ô nào trống" : "5 rows, no empty boxes",
  poster: vi ? "Đủ ngày, giờ, địa chỉ, đứng xa 3 mét vẫn đọc được" : "Has day, time and address, readable from 3 metres away",
  page: vi ? "Bấm được trên điện thoại, đủ 3 mục" : "The button works on a phone, 3 items are there",
})[type];
const typeOf = (task: Task): OwnType => TYPES.find((type) => type === task.type) ?? "text";
/** The pieces of a goal: “5 places, with price and size” has three. */
const pieces = (goal: string) => goal.split(/[,;.]\s+|\s+(?:và|and|with|kèm)\s+/i).map((one) => one.trim().replace(/[.!]$/, "")).filter((one) => one.length > 2).slice(0, 5).map((one) => one[0].toUpperCase() + one.slice(1));

/** What the script hands over for a plan it has never seen: paper to fill in, laid out from the title and the goal. */
export function placeholder(job: Job, task: Task): Scripted {
  const vi = job.lang === "vi";
  const type = typeOf(task);
  const vague = isVague(task.goal);
  const done = vi ? "Xong khi" : "Done when";
  const goal = `${done}: ${task.goal || `${BLANK} (${vi ? "ví dụ" : "for example"}: ${better(type, vi)})`}`;
  const facts = readFacts(job.ask, job.lang);
  const about = plain(`${task.title}. ${task.goal}`).replace(vi ? /$^/ : /\bten\b/g, "");
  const from = task.needs.flatMap((id) => job.tasks.find((other) => other.id === id)?.file ?? []);
  const wanted = task.goal && !vague ? pieces(task.goal) : [];
  const paper = (): Output => {
    if (type === "table") {
      const found = COLUMNS.flatMap(([words, viet, en]) => { const at = about.search(words); return at < 0 ? [] : [{ at, name: vi ? viet : en }]; }).sort((a, b) => a.at - b.at).slice(0, 3).map(({ name }) => name);
      const columns = ["#", ...(found.some((name) => name === "Tên" || name === "Name") ? [] : [vi ? "Mục" : "Item"]), ...found];
      if (columns.length < 3) columns.push(vi ? "Ghi chú" : "Notes");
      const count = Number(/(?<![\d.,/])\d{1,4}(?![\d.,/:%]\d|\s?(?:tr|k|%|h|trieu|phut|gio|years?|minutes?|hours?)\b)/.exec(plain(task.goal))?.[0] ?? 5) || 5;
      const shown = Math.min(count, 20);
      const row = (first: string) => columns.map((_, i) => (i ? BLANK : first));
      return { type, title: task.title, columns, rows: [...Array.from({ length: shown }, (_, i) => row(String(i + 1))), ...(count > shown ? [columns.map((_, i) => (i === 0 ? `${shown + 1}–${count}` : i === 1 ? (vi ? "chép thêm dòng" : "copy the row") : ""))] : [])], note: [goal, ...(from.length ? [`${vi ? "Lấy từ" : "Taken from"}: ${from.join(", ")}`] : [])].join(". ") };
    }
    if (type === "poster") return { type, headline: short(job.ask, 34), lines: [`${facts.date ?? (vi ? "… ghi ngày" : "… add the date")}, ${facts.time ?? (vi ? "… ghi giờ" : "… add the time")}`, vi ? "… ghi địa chỉ" : "… add the address"], picture: "star", background: "#4fd3b0" };
    if (type === "page") return { type, title: task.title, intro: `${short(job.ask, 90)}. ${goal}`, items: (wanted.length > 1 ? wanted : vi ? ["Mục 1: … ghi tên", "Mục 2: … ghi tên", "Mục 3: … ghi tên"] : ["Item 1: … add a name", "Item 2: … add a name", "Item 3: … add a name"]).map((name) => ({ name, price: 0 })), button: vi ? "Gửi" : "Send", color: "#3f4fb8" };
    return { type: "text", title: task.title, body: [
      vi ? "Câu đầu, nói luôn điều quan trọng nhất: …" : "First sentence, the most important thing: …",
      ...(wanted.length ? wanted : vi ? ["Chuyện gì, cho ai", "Vì sao cần", "Việc phải làm, ai làm, trước ngày nào"] : ["What it is, and for whom", "Why it is needed", "What has to be done, by whom and when"]).map((one) => `${one}: …`),
      ...(from.length ? [`${vi ? "Lấy từ" : "Taken from"} ${from.join(", ")}: …`] : []), vi ? "Còn thiếu gì, hỏi ai: …" : "Still missing, and who to ask: …", goal,
    ].join("\n\n") };
  };
  const inside = (text: string) => JSON.stringify(text).slice(1, -1);
  const address = JSON.stringify(vi ? "… ghi địa chỉ" : "… add the address");
  return { ...task, seconds: 6, steps: [...(from.length ? from.map((file) => `read ${file}`) : ["read request.txt"]), `write ${task.file}`], output: vague && type !== "poster" ? JSON.parse(JSON.stringify(paper()).replaceAll(inside(goal), () => inside(`${done}: ${better(type, vi)}`))) as Output : paper(),
    // A goal of taste is sent back once, with one that can be checked in its place.
    ...(vague ? { slip: { note: vi ? `“${task.goal}” thì mỗi người thấy một kiểu. Thử: “${better(type, vi)}”` : `“${task.goal}” is a matter of taste. Try: “${better(type, vi)}”`, ...(type === "poster" ? { wrong: `"${BLANK}"`, right: address } : { wrong: inside(goal), right: inside(`${done}: ${better(type, vi)}`) }) } } : {}) };
}
export function placeholderFinal(job: Job): Final {
  const vi = job.lang === "vi";
  const names = (tasks: Task[]) => tasks.map(({ title }) => `“${title}”`).join(", ");
  const free = job.tasks.filter(({ needs }) => !needs.length);
  const rest = job.tasks.filter(({ needs }) => needs.length);
  const summary = vi
    ? [`Mỗi phần trong kế hoạch của bạn giờ có một tờ để điền. Bắt đầu với ${names(free)}, vì không phải chờ ai.`, ...(rest.length ? [`${names(rest)} làm sau, khi đã có thứ cần chờ.`] : []), "Điền xong phần nào thì đọc lại dòng “Xong khi” của phần đó, đạt rồi mới qua phần sau."]
    : [`Every part of your plan now has a sheet to fill in. Start with ${names(free)}: nothing has to come first.`, ...(rest.length ? [`${names(rest)} can follow once those are done.`] : []), "After each part, read its “Done when” line. Go on only when it is true."];
  return { type: "final", title: short(job.ask, 90), summary: summary.join("\n\n"), review: job.tasks.filter(({ goal }) => isVague(goal)).map((task) => (vi ? `${task.title}: “${task.goal}” khó kiểm tra. Thử ghi “${better(typeOf(task), vi)}”.` : `${task.title}: “${task.goal}” is hard to check. Try “${better(typeOf(task), vi)}”.`)) };
}
export const noGoal = (lang: Lang, task: Task) => (lang === "vi" ? `Không có tiêu chí để so. Thử ghi: “${better(typeOf(task), true)}”` : `No goal to check it against. Try: “${better(typeOf(task), false)}”`);

export type Tip = { id: string; bad: boolean; text: string };
const VAGUE = /^(?:(?:it|is|looks?|must|be|should|very|really|thật|phải|rất|cho|làm|trông|nhìn)\s+)*(?:good|great|nice|pretty|perfect|beautiful|high quality|professional|ok|okay|done|đẹp|tốt|hay|ổn|xịn|chuẩn|chuyên nghiệp|hoàn hảo|xong)[.! ]*$/iu;
/** What an experienced lead would say about the plan. */
export function coach({ ask, parts }: OwnPlan, vi: boolean, checker: string | null = null): Tip[] {
  const tips: Tip[] = [];
  const add = (id: string, bad: boolean, en: string, viet: string) => tips.push({ id, bad, text: vi ? viet : en });
  if (!ask.trim()) add("ask", true, "Say what you want to have at the end.", "Hãy viết bạn muốn có gì khi xong việc.");
  parts.forEach((part, i) => {
    const n = i + 1;
    if (!part.title.trim()) add(`title${n}`, true, `Part ${n} has no name.`, `Phần ${n} chưa có tên.`);
    if (!part.goal.trim()) add(`goal${n}`, true, `Part ${n} has no goal. The checker has nothing to hold it against and will send it back.`, `Phần ${n} chưa có tiêu chí. Người kiểm tra không có gì để so nên sẽ trả về.`);
    else if (VAGUE.test(part.goal.trim())) add(`vague${n}`, true, `“${part.goal.trim()}” in part ${n} is a matter of taste. Name something you can count or point at.`, `“${part.goal.trim()}” ở phần ${n} là chuyện ý thích. Hãy ghi điều đếm được hoặc chỉ ra được.`);
    const same = parts.findIndex((other) => other.title.trim() && other.title.trim().toLowerCase() === part.title.trim().toLowerCase());
    if (same >= 0 && same < i) add(`same${n}`, true, `Parts ${same + 1} and ${n} are the same work. Two agents would do it twice.`, `Phần ${same + 1} và phần ${n} trùng nhau. Hai agent sẽ làm một việc hai lần.`);
  });
  if (parts.length === 1) add("one", false, "One part is one agent’s work. You do not need a team for this.", "Chỉ một phần thì một agent là đủ, chưa cần cả đội.");
  else if (parts.every((part, i) => i === 0 || part.needs.includes(parts[i - 1].id))) add("chain", true, "Every part waits for the one before it, so nobody works side by side. Untick what a part can do without.", "Phần nào cũng chờ phần trước nên không ai làm song song. Bỏ chọn những gì không thật sự cần chờ.");
  if (parts.length > 1 && !parts.some((part) => part.kind === "gather")) add("facts", false, "Nobody gathers facts. The others only know what is in your request.", "Không ai đi tìm dữ kiện. Các agent khác chỉ biết những gì có trong yêu cầu của bạn.");
  if (checker) add("off", true, `${checker} has the day off, so nobody will check this.`, `${checker} đang nghỉ nên sẽ không ai kiểm tra.`);
  return tips;
}
