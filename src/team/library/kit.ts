import type { Output } from "../outputs";
import type { Lang, Scripted } from "../jobs";
import type { Facts, Money } from "./facts";

export type Table = Extract<Output, { type: "table" }>;
export type Text = Extract<Output, { type: "text" }>;
/** One part, before it is turned into a task. A slip is what the checker says, then the piece that is wrong at first, then the same piece put right. */
export type Piece = { id: string; who: Scripted["who"]; file: string; title: string; goal: string; needs?: string[]; out: Output; slip?: [note: string, wrong: unknown, right: unknown] };
/** `todo` is what only the visitor can fill in or decide. */
export type Built = { assumed: string[]; summary: string; todo: string[]; parts: Piece[] };

/** Splits a whole number by weights. The pieces always add up to it. */
export function share(total: number, weights: number[], step = 1): number[] {
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  const units = Math.round(total / step);
  const exact = weights.map((weight) => (units * weight) / all);
  const parts = exact.map(Math.floor);
  const order = exact.map((value, i) => [value - parts[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let left = units - parts.reduce((sum, part) => sum + part, 0), i = 0; left > 0; left--, i++) parts[order[i % order.length][1]]++;
  return parts.map((part) => Math.round(part * step * 100) / 100);
}
/** The same for money, in amounts people would write down: the last one takes what is left over. */
export function shareMoney(total: number, weights: number[]): number[] {
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  const rough = Math.max(1, 10 ** (Math.floor(Math.log10(total)) - 2));
  // 15% of 45 million is 6.75 million, so it is not rounded to 6.8 when every share comes out even.
  const step = total % 1 ? 0.01 : [rough, rough / 10, rough / 100].find((one) => one >= 1 && weights.every((weight) => (total * weight) % (all * one) === 0)) ?? rough;
  const parts = weights.map((weight) => Math.round(Math.floor((total * weight) / all / step) * step * 100) / 100);
  parts[parts.length - 1] = Math.round((total - parts.slice(0, -1).reduce((sum, part) => sum + part, 0)) * 100) / 100;
  return parts;
}

export type Kit = {
  f: Facts; vi: boolean; lang: Lang;
  /** Picks the language. */
  t: <V>(vi: V, en: V) => V;
  /** 1500 → “1.500” or “1,500”. */
  n: (value: number) => string;
  /** With its currency, or without one when nobody named it. */
  m: (value: number, sign?: Money["sign"]) => string;
  /** “1 night”, “2 nights”. Vietnamese needs no plural. */
  s: (value: number, vi: string, en: string) => string;
  /** The date and time they gave, or a blank to fill in. */
  date: string; time: string;
  /** “Trước 7 ngày (5/12)”: the real date next to it, when the visitor gave one to count from. */
  at: (when: string, days: number) => string;
  /** Joins what there is. */
  p: (...lines: string[]) => string;
};
export function kitOf(f: Facts): Kit {
  const vi = f.lang === "vi";
  const n = (value: number) => {
    const [whole, rest] = String(Math.round(value * 100) / 100).split(".");
    return whole.replace(/\B(?=(\d{3})+$)/g, vi ? "." : ",") + (rest ? (vi ? "," : ".") + rest : "");
  };
  return {
    f, vi, lang: f.lang, n,
    t: (a, b) => (vi ? a : b),
    m: (value, sign = f.money?.sign ?? "") => (sign === "đ" ? (vi && value >= 1e9 && value % 1e7 === 0 ? `${n(value / 1e9)} tỷ` : vi && value >= 1e6 && value % 1e4 === 0 ? `${n(value / 1e6)} triệu` : `${n(value)} đ`) : `${sign}${n(value)}`),
    s: (value, a, b) => (vi ? `${n(value)} ${a}` : `${n(value)} ${b}${value === 1 ? "" : "s"}`),
    date: f.date ?? (vi ? "… ghi ngày" : "… add the date"), time: f.time ?? (vi ? "… ghi giờ" : "… add the time"),
    at: (when, days) => {
      if (!f.day) return when;
      const day = new Date(f.day.getFullYear(), f.day.getMonth(), f.day.getDate() + days);
      // A step that should have been done already has no date to give.
      if (days < 0 && +day < new Date().setHours(0, 0, 0, 0)) return `${when} (${vi ? "đã qua, làm ngay" : "already past, do it now"})`;
      return `${when} (${vi ? `${day.getDate()}/${day.getMonth() + 1}` : day.toLocaleDateString("en-GB", { day: "numeric", month: "short" })})`;
    },
    p: (...lines) => lines.filter(Boolean).join("\n\n"),
  };
}
export const table = (title: string, columns: string[], rows: string[][], note = ""): Table => ({ type: "table", title, columns, rows, note });
export const text = (title: string, ...lines: string[]): Text => ({ type: "text", title, body: lines.filter(Boolean).join("\n\n").replace(/… (?=[.,?”)])/g, "…\u00a0") });
/** The money they have, for everybody together. */
export const purse = ({ money, people }: Facts, fallback = people ?? 1) => (money ? (money.each ? money.value * (people ?? fallback) : money.value) : 0);

/** A piece of the written-out JSON, so only this very spot changes. */
const piece = (value: unknown) => (typeof value === "string" ? JSON.stringify(value).slice(1, -1) : JSON.stringify(value));
export function toTasks(parts: Piece[], lang: Lang): Scripted[] {
  const file = (id: string) => parts.find((part) => part.id === id)!.file;
  return parts.map(({ id, who, title, goal, needs = [], out, slip, ...part }, i) => ({
    id, who, title, goal, needs, file: part.file, type: out.type, output: out, doing: title, seconds: 5 + (i % 3),
    steps: [...(needs.length ? needs.map((need) => `read ${file(need)}`) : ["read request.txt"]), `write ${part.file}`, `check ${part.file}`],
    brief: out.type === "table" ? `${title}. ${lang === "vi" ? "Bảng có các cột" : "A table with the columns"}: ${out.columns.join(", ")}` : title,
    ...(slip ? { slip: { note: slip[0], wrong: piece(slip[1]), right: piece(slip[2]) } } : {}),
  }));
}
/** Who starts now and who waits, in one or two sentences. */
export function describe(parts: Pick<Piece, "id" | "who" | "title" | "needs">[], vi: boolean): string {
  const names = (list: string[]) => { const all = [...new Set(list)]; return all.length > 1 ? `${all.slice(0, -1).join(", ")} ${vi ? "và" : "and"} ${all.at(-1)}` : all[0]; };
  const who = (id: string) => `{${parts.find((part) => part.id === id)!.who}}`;
  const free = names(parts.filter(({ needs }) => !needs?.length).map(({ who: id }) => `{${id}}`));
  const waits = parts.filter(({ needs }) => needs?.length).map((part) => (vi ? `phần “${part.title}” chờ ${names(part.needs!.map(who))}` : `“${part.title}” waits for ${names(part.needs!.map(who))}`));
  const rest = waits.join("; ");
  return vi ? `Mình chia ${parts.length} phần. ${free} làm được ngay${rest ? `, ${rest}` : ""}.` : `${parts.length} parts. ${free} can start now${rest ? `, ${rest}` : ""}.`;
}
