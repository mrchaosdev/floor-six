import { isVague, type OwnPlan } from "./own";

export type Tip = { id: string; bad: boolean; text: string };
/** What an experienced lead would say about the plan. */
export function coach({ ask, parts }: OwnPlan, vi: boolean, checker: string | null = null): Tip[] {
  const tips: Tip[] = [];
  const add = (id: string, bad: boolean, en: string, viet: string) => tips.push({ id, bad, text: vi ? viet : en });
  if (!ask.trim()) add("ask", true, "Say what you want to have at the end.", "Hãy viết bạn muốn có gì khi xong việc.");
  parts.forEach((part, i) => {
    const n = i + 1;
    if (!part.title.trim()) add(`title${n}`, true, `Part ${n} has no name.`, `Phần ${n} chưa có tên.`);
    if (!part.goal.trim()) add(`goal${n}`, true, `Part ${n} has no goal. The checker has nothing to hold it against and will send it back.`, `Phần ${n} chưa có tiêu chí. Người kiểm tra không có gì để so nên sẽ trả về.`);
    else if (isVague(part.goal)) add(`vague${n}`, true, `“${part.goal.trim()}” in part ${n} is a matter of taste. Name something you can count or point at.`, `“${part.goal.trim()}” ở phần ${n} là chuyện ý thích. Hãy ghi điều đếm được hoặc chỉ ra được.`);
    const same = parts.findIndex((other) => other.title.trim() && other.title.trim().toLowerCase() === part.title.trim().toLowerCase());
    if (same >= 0 && same < i) add(`same${n}`, true, `Parts ${same + 1} and ${n} are the same work. Two agents would do it twice.`, `Phần ${same + 1} và phần ${n} trùng nhau. Hai agent sẽ làm một việc hai lần.`);
  });
  if (parts.length === 1) add("one", false, "One part is one agent’s work. You do not need a team for this.", "Chỉ một phần thì một agent là đủ, chưa cần cả đội.");
  else if (parts.every((part, i) => i === 0 || part.needs.includes(parts[i - 1].id))) add("chain", true, "Every part waits for the one before it, so nobody works side by side. Untick what a part can do without.", "Phần nào cũng chờ phần trước nên không ai làm song song. Bỏ chọn những gì không thật sự cần chờ.");
  if (parts.length > 1 && !parts.some((part) => part.kind === "gather")) add("facts", false, "Nobody gathers facts. The others only know what is in your request.", "Không ai đi tìm dữ kiện. Các agent khác chỉ biết những gì có trong yêu cầu của bạn.");
  if (checker) add("off", true, `${checker} has the day off, so nobody will check this.`, `${checker} đang nghỉ nên sẽ không ai kiểm tra.`);
  return tips;
}
