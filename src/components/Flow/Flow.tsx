import { useState } from "react";
import { Copy } from "lucide-react";
import { cn } from "@/lib/cn";
import { FINAL, isStuck, type Director, type Plan, type Status, type View } from "@/team/director";
import type { Task } from "@/team/jobs";
import { modelId, sum, total } from "@/team/cost";
import { lesson, toPrompt } from "@/content/lesson";
import { person, type Role } from "@/team/staff";

type Point = [number, number];
type Edge = { id: string; path: string; color: string; state: "off" | "on" | "moving" | "back" };

/** How many others have to finish first, one after the other. */
function depths(tasks: Task[]) {
  const depth = new Map<string, number>();
  for (const task of tasks) depth.set(task.id, Math.max(0, ...task.needs.map((id) => (depth.get(id) ?? 0) + 1)));
  return depth;
}
/** Whoever waits stands right below what they wait for. */
function rows(tasks: Task[]) {
  const order: Task[] = [];
  const add = (task: Task) => {
    if (order.includes(task)) return;
    order.push(task);
    tasks.filter((next) => next.needs[0] === task.id).forEach(add);
  };
  tasks.filter((task) => !task.needs.length).forEach(add);
  tasks.forEach(add);
  return order;
}

/** The part worth looking at, when nobody has picked one. */
function current({ phase, stuck }: View, plan: Plan): string {
  const [first] = stuck;
  if (first) return first.who === "review" ? "review" : first.part ?? "lead";
  if (phase === "merging" || phase === "done") return FINAL;
  if (phase !== "working") return "lead";
  const at = (status: Status) => plan.job.tasks.find((task) => plan.status[task.id] === status)?.id;
  return at("fixing") ?? at("waiting") ?? at("doing") ?? "review";
}

/** What to open for a person: the part they are on, else their first one. */
export function partOf(plan: Plan, who: Role): string {
  if (who === "review") return "review";
  const own = plan.job.tasks.filter((task) => plan.owner[task.id] === who);
  return (own.find((task) => !["todo", "done"].includes(plan.status[task.id])) ?? own[0])?.id ?? "lead";
}

/** The job as a map that lights up while it runs. Pick anyone to see what they were given, and what they were not. */
export function Flow({ director, view, plan, picked, onPick }: { director: Director; view: View; plan: Plan; picked: string | null; onPick: (id: string | null) => void }) {
  const words = lesson(view.look.lang);
  const { ui } = view.look;
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const checked = !view.away.includes("review");
  const begun = view.phase === "working" || view.phase === "merging" || view.phase === "done";
  const tasks = rows(plan.job.tasks);
  const depth = depths(plan.job.tasks);
  const columns = Math.max(...depth.values()) + 4;
  const x = (column: number) => ((column + 0.5) / columns) * 100;
  const y = (row: number) => ((row + 0.5) / tasks.length) * 100;
  const place = new Map<string, Point>(tasks.map((task, row) => [task.id, [depth.get(task.id)! + 1, row]]));
  const final = plan.status[FINAL];
  const selected = picked && (place.has(picked) || ["lead", "review", FINAL].includes(picked)) ? picked : current(view, plan);

  // Every part has a row to itself, so a line can run straight along it and bend only next to the lead and the checker.
  const bend = (fromX: number, fromY: number, toX: number, toY: number) => `C ${(fromX + toX) / 2} ${fromY} ${(fromX + toX) / 2} ${toY} ${toX} ${toY}`;
  const edges: Edge[] = tasks.flatMap((task): Edge[] => {
    const [column, row] = place.get(task.id)!;
    const status = plan.status[task.id];
    const color = person(plan.owner[task.id]).ink;
    return [
      { id: `slip-${task.id}`, path: `M ${x(0)} 50 ${bend(x(0), 50, x(1), y(row))} L ${x(column)} ${y(row)}`, color: person("lead").ink, state: begun ? "on" : "off" },
      ...task.needs.map((id): Edge => {
        const [c, r] = place.get(id)!;
        const from = person(plan.owner[id]).ink;
        return { id: `${id}-${task.id}`, path: `M ${x(c)} ${y(r)} C ${x(c)} ${y(row) - 18 / tasks.length} ${x(c)} ${y(row) - 18 / tasks.length} ${x(column)} ${y(row) - 18 / tasks.length}`, color: from, state: plan.status[id] !== "done" ? "off" : status === "waiting" || status === "doing" ? "moving" : "on" };
      }),
      { id: `check-${task.id}`, path: `M ${x(column)} ${y(row)} L ${x(columns - 3)} ${y(row)} ${bend(x(columns - 3), y(row), x(columns - 2), 50)}`, color: status === "fixing" ? "#ff8d85" : color, state: status === "checking" ? "moving" : status === "fixing" ? "back" : status === "done" ? "on" : "off" },
    ];
  });
  edges.push({ id: "end", path: `M ${x(columns - 2)} 50 L ${x(columns - 1)} 50`, color: person("lead").ink, state: final === "done" ? "on" : final === "todo" ? "off" : "moving" });

  const node = (id: string, [column, top]: Point, who: Role, title: string, status: Status, away = false) => {
    const stuck = id === "lead" ? view.stuck.some((item) => item.step === "plan") : id === "review" ? view.stuck.some((item) => item.who === "review") : id === FINAL ? isStuck(view, id) : director.held(id);
    const busy = !stuck && (status === "doing" || status === "checking" || status === "fixing");
    const { ink, name } = person(who);
    return (
      <li key={id} className="absolute w-[6.9rem] min-[90rem]:w-[7.7rem] -translate-x-1/2 -translate-y-1/2" style={{ left: `${x(column)}%`, top: `${top}%` }}>
        <button type="button" aria-pressed={selected === id} onClick={() => onPick(id)}
          className={cn("block w-full border-2 px-1.5 py-1 text-left text-[13px] min-[90rem]:px-2 min-[90rem]:text-[14px] leading-tight outline-offset-2 aria-pressed:outline-[3px] aria-pressed:outline-white", busy ? "text-[#1c1e2c]" : "bg-[var(--t1)] text-white hover:bg-[var(--t5)]", (status === "todo" || status === "waiting" || away) && "border-dashed")}
          style={{ borderColor: stuck ? "#ffdc5e" : status === "fixing" ? "#ff8d85" : ink, borderStyle: stuck ? "dashed" : undefined, background: busy && status === "fixing" ? "#ff8d85" : busy ? ink : undefined }}>
          <span className="flex justify-between gap-1 font-semibold whitespace-nowrap" style={busy ? undefined : { color: ink }}><span className="truncate">{away ? words.nobody : name}</span><span className="shrink-0 font-normal">{away ? "" : stuck ? words.stuck.label : id === "lead" ? "" : ui.status[status]}</span></span>
          <span className="line-clamp-2">{title}</span>
        </button>
      </li>
    );
  };
  const all = tasks.map((task) => plan.status[task.id]);
  const leadNow: Status = view.phase === "asking" || view.phase === "planning" ? "doing" : "done";
  const checkNow: Status = all.includes("checking") || final === "checking" ? "checking" : final === "done" ? "done" : "todo";

  const copy = async () => {
    try { await navigator.clipboard.writeText(toPrompt(plan, checked)); setCopied("yes"); } catch { setCopied("no"); }
  };
  const list = (label: string, items: string[]) => <div><dt className="font-semibold text-[var(--hot2)]">{label}</dt>{items.map((item) => <dd key={item} className="text-white">{item}</dd>)}</div>;

  const task = plan.job.tasks.find((item) => item.id === selected);
  const file = (id: string) => plan.job.tasks.find((item) => item.id === id)!.file;
  const others = task ? plan.job.tasks.filter((item) => item !== task && !task.needs.includes(item.id)).map((item) => item.file) : [];
  const about = task
    ? {
      gets: [words.request, `${words.slip}: ${task.brief ?? task.title}`, `${words.goal}: ${task.goal || "?"}`, ...task.needs.map(file), ...(task.sources ?? []).map((name) => `api/${name}`)],
      blind: [words.yourChat, ...(others.length ? [`${words.others} ${others.join(", ")}`] : [])],
      gives: [task.file], why: task.needs.length ? words.waits(task.needs.map(file).join(", ")) : words.side,
    }
    : words[selected === "review" ? "review" : selected === FINAL ? "final" : "lead"];
  const who: Role = task ? plan.owner[task.id] : selected === "review" ? "review" : "lead";
  const model = modelId(task ? { tier: plan.tier[task.id], maker: plan.maker[task.id] } : director.model(who));

  // Checking a part is on the checker’s bill, not on that of whoever made it.
  const spent = view.spends.filter((spend) => spend.job === view.job && spend.who === who && (task ? spend.part === task.id : selected === FINAL ? spend.part === FINAL : selected === "lead" ? spend.part !== FINAL && !tasks.some(({ id }) => id === spend.part) : true));

  return (
    <div className="flex h-full flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="min-w-0 shrink-0 overflow-x-auto lg:flex-1 lg:shrink lg:overflow-y-auto">
        <div className="relative m-3" style={{ minWidth: `${columns * 7.1}rem`, height: `max(${tasks.length * 4.6}rem, 15rem)` }}>
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
            {edges.map(({ id, path, color, state }) => <path key={id} d={path} fill="none" vectorEffect="non-scaling-stroke" stroke={state === "off" ? "var(--t3)" : color} strokeWidth={state === "off" ? 2 : 3} strokeDasharray={state === "on" ? undefined : state === "off" ? "2 6" : "8 6"} className={state === "moving" ? "f6-run" : state === "back" ? "f6-run f6-back" : undefined} />)}
          </svg>
          <ul>
            {node("lead", [0, 50], "lead", words.splits, leadNow)}
            {tasks.map((item) => { const [column, row] = place.get(item.id)!; return node(item.id, [column, y(row)], plan.owner[item.id], item.title, plan.status[item.id]); })}
            {node("review", [columns - 2, 50], "review", words.checks, checked ? checkNow : "todo", !checked)}
            {node(FINAL, [columns - 1, 50], "lead", words.result, final)}
          </ul>
        </div>
        <p className="px-4 pb-3 text-[15px]">{words.tap}</p>
      </div>
      <div className="shrink-0 border-t-2 border-[var(--t2)] bg-[var(--t1)] px-4 py-3 text-[15px] lg:w-[17rem] min-[90rem]:w-[19rem] lg:overflow-y-auto lg:border-t-0 lg:border-l-2">
        <p className="flex items-baseline justify-between gap-3"><b className="font-semibold" style={{ color: person(who).ink }}>{person(who).name}</b><span>{model}{spent.length ? <span className="text-white"> {total(sum(spent), spent.some(({ real }) => real), view.look.lang)}</span> : null}</span></p>
        <dl className="mt-2 grid gap-2 [overflow-wrap:anywhere]">
          {list(words.gets, about.gets)}{list(words.blind, about.blind)}{list(words.gives, about.gives)}{list(words.why, [about.why])}
        </dl>
        <div className="mt-3 grid justify-items-start gap-2">
          {view.phase === "asking" ? <button type="button" onClick={() => director.approve()} className="bg-[var(--hot)] px-4 py-1.5 font-semibold text-[var(--on-hot)] hover:bg-[var(--hot2)]">{ui.run}</button> : null}
          {picked ? <button type="button" onClick={() => onPick(null)} className="underline decoration-2 underline-offset-4 hover:text-white">{words.follow}</button> : null}
          <button type="button" onClick={() => void copy()} className="flex items-center gap-2 border-2 border-[var(--t3)] px-3 py-1 text-left hover:border-white hover:text-white"><Copy size={15} className="shrink-0" />{words.copy}</button>
          <p role="status">{copied === "yes" ? words.copied : copied === "no" ? words.copyFailed : ""}</p>
        </div>
      </div>
    </div>
  );
}
