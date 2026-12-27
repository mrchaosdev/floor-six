import type { Final, Job, Lang, Scripted, Task } from "./jobs";
import type { Output } from "./outputs";
import type { Kind } from "./staff";

/** A plan you made yourself. */
export type OwnType = "text" | "table" | "poster" | "page";
/** Links store the place in these two lists, so only add at the end. */
export const TYPES: OwnType[] = ["text", "table", "poster", "page"];
export const KINDS: Kind[] = ["gather", "analyse", "make"];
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

/** What the script hands over for a plan it has never seen. It says so, instead of pretending. */
export function placeholder(job: Job, task: Task): Scripted {
  const vi = job.lang === "vi";
  const note = vi ? "Bản diễn thử, chưa có AI nào viết phần này. Nối API để làm thật." : "This is the scripted demo, so no AI wrote this. Connect your API to get the real thing.";
  const goal = task.goal || (vi ? "Chưa có tiêu chí" : "No goal given");
  const outputs: Record<OwnType, Output> = {
    text: { type: "text", title: task.title, body: `${vi ? "Xong khi" : "Done when"}: ${goal}\n\n${note}` },
    table: { type: "table", title: task.title, columns: vi ? ["Mục", "Nội dung"] : ["Item", "Content"], rows: [[vi ? "Xong khi" : "Done when", goal], [vi ? "Dữ liệu" : "Data", vi ? "Chưa có" : "None yet"]], note },
    poster: { type: "poster", headline: task.title, lines: [vi ? "Bản diễn thử" : "Scripted demo"], picture: "star", background: "#4fd3b0" },
    page: { type: "page", title: task.title, intro: note, items: [{ name: vi ? "Mục mẫu" : "Sample item", price: 0 }], button: "OK", color: "#3f4fb8" },
  };
  return { ...task, seconds: 6, steps: [...task.needs.map((id) => `read ${job.tasks.find((item) => item.id === id)?.file}`), `write ${task.file}`], output: outputs[task.type as OwnType] ?? outputs.text };
}
export function placeholderFinal(job: Job): Final {
  const vi = job.lang === "vi";
  return { type: "final", title: job.ask, summary: vi ? "Kế hoạch của bạn đã chạy hết các bước. Nội dung bên dưới là bản diễn thử." : "Your plan ran from start to finish. The content below is only a stand-in.", review: [] };
}
export const noGoal = (lang: Lang) => (lang === "vi" ? "Không có tiêu chí để so" : "No goal to check it against");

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
