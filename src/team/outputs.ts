/** What an agent can hand over. Each kind has its own sheet of paper in Sheet.tsx. */
export const PICTURES = ["bun", "house", "heart", "star", "cup", "note", "none"] as const;
export type Picture = (typeof PICTURES)[number];

export type Output =
  | { type: "text"; title: string; body: string }
  | { type: "table"; title: string; columns: string[]; rows: string[][]; note: string }
  | { type: "poster"; headline: string; lines: string[]; picture: Picture; background: string }
  | { type: "chart"; title: string; labels: string[]; series: { name: string; values: number[] }[]; note: string }
  | { type: "page"; title: string; intro: string; items: { name: string; price: number }[]; button: string; color: string }
  | { type: "floor"; title: string; desks: number; rooms: string[] }
  /** What the lead puts together at the end. The parts are shown underneath it. */
  | { type: "final"; title: string; summary: string; review: string[] };

/** Half-written work: any field may still be missing. */
export type Draft = { type: Output["type"] } & Record<string, unknown>;

/** Reads JSON that has not all arrived yet, by closing whatever is still open. */
export function readPartial(text: string): Record<string, unknown> | null {
  let quoted = false;
  let escaped = false;
  let open = "";
  let safe = { at: 0, open: "" };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === "{" || c === "[") { open = (c === "{" ? "}" : "]") + open; safe = { at: i + 1, open }; }
    else if (c === "}" || c === "]") open = open.slice(1);
    else if (c === ",") safe = { at: i, open };
  }
  const whole = escaped ? text.slice(0, -1) : text;
  // The 4 of 45000 is not a price yet.
  const cut = !quoted && /[\d.]$/.test(text);
  for (const attempt of [...(cut ? [] : [whole + (quoted ? '"' : "") + open]), text.slice(0, safe.at) + safe.open]) {
    try {
      const value: unknown = JSON.parse(attempt);
      return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
    } catch { /* try the shorter one */ }
  }
  return null;
}

/** Black or white, whichever can be read on the colour. */
export function inkOn(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(color.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#26283a" : "#ffffff";
}
export const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Prices come without a currency. Thousands on a Vietnamese page are dong. */
export const money = (price: number, vi: boolean) => (vi && price >= 1000 ? `${price.toLocaleString("vi-VN")} đ` : `$${price}`);

/** The whole job as one text file. */
export function toMarkdown(final: Output, parts: { file: string; output: Output }[], check = "To check yourself"): string {
  const cell = (value: unknown) => String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
  const table = (head: string[], rows: unknown[][]) => [head, head.map(() => "---"), ...rows].map((row) => `| ${row.map(cell).join(" | ")} |`).join("\n");
  const write = (it: Output): string => {
    if (it.type === "final") return [`# ${it.title}`, it.summary, ...(it.review.length ? [`## ${check}\n\n${it.review.map((line) => `- ${line}`).join("\n")}`] : [])].join("\n\n");
    if (it.type === "text") return `### ${it.title}\n\n${it.body}`;
    if (it.type === "table") return `### ${it.title}\n\n${table(it.columns, it.rows)}\n\n${it.note}`;
    if (it.type === "chart") return `### ${it.title}\n\n${table(["", ...it.labels], it.series.map(({ name, values }) => [name, ...values]))}\n\n${it.note}`;
    if (it.type === "poster") return `### ${it.headline}\n\n${it.lines.join("\n\n")}`;
    if (it.type === "page") return `### ${it.title}\n\n${it.intro}\n\n${it.items.map(({ name, price }) => `- ${name}${price ? `, ${money(price, /[ăâđêôơưạảấầẩậắặếềểệốồổộớờợứừựị]/i.test(it.title + it.intro))}` : ""}`).join("\n")}\n\nButton: ${it.button}`;
    return `### ${it.title}\n\n${it.desks} desks, ${it.rooms.join(", ")}`;
  };
  return `${[write(final), ...parts.map(({ file, output }) => `## ${file}\n\n${write(output)}`)].join("\n\n")}\n`;
}
