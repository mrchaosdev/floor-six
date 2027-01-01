import type { Job, Lang, Task } from "./jobs";
import { STAFF, isOwn, type Kind, type OwnId } from "./staff";

/** A plan you made yourself. */
export type OwnType = "text" | "table" | "poster" | "page";
/** Links store the place in these two lists, so only add at the end. */
export const TYPES: OwnType[] = ["text", "table", "poster", "page"];
export const KINDS: Kind[] = ["gather", "analyse", "make"];
const VAGUE = /^(?:(?:it|is|looks?|must|be|should|very|really|thật|phải|rất|cho|làm|trông|nhìn)\s+)*(?:good|great|nice|pretty|perfect|beautiful|high quality|professional|ok|okay|done|đẹp|tốt|hay|ổn|xịn|chuẩn|chuyên nghiệp|hoàn hảo|xong)[.! ]*$/iu;
/** Nothing anybody can count or point at. */
export const isVague = (goal: string) => VAGUE.test(goal.trim());
export type OwnPart = { id: string; title: string; goal: string; kind: Kind; type: OwnType; needs: string[];
  /** One of the people you added. Links leave this out: nobody else has them. */
  who?: OwnId };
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
    const mine = isOwn(part.who) && STAFF.some(({ id }) => id === part.who) ? part.who : null;
    return { id: part.id, who: mine ?? (part.kind === "make" ? (makers++ % 2 ? "make2" : "make1") : part.kind), title, goal: part.goal.trim(), doing: title, file, type: part.type, needs: part.needs, brief: title };
  });
  return { ask: ask.trim(), lang, tasks, assumed: [], plan: lang === "vi" ? "Mình làm đúng theo kế hoạch của bạn." : "I follow your plan as it is." };
}
