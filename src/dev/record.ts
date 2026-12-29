import type { Book } from "./store.ts";
import type { Plan } from "./wire.ts";

/** The words of a record. They come from the page, so that it is in the language of whoever reads it. */
export type RecordWords = { plan: string; result: string; changes: string; tests: string; back: string; notes: string; asked: string; yes: string; no: string; done: string; round: (n: number) => string; more: (n: number) => string; states: Record<string, string>; cost: (usd: string) => string; unknown: string };

const MOST_FILES = 60;
/** Something in a line of code. A line may hold backquotes itself, so there is always one more around it. */
export function tick(text: string) {
  const line = text.replace(/\s*\n\s*/g, " ⏎ ");
  const fence = "`".repeat(Math.max(0, ...[...line.matchAll(/`+/g)].map(([one]) => one.length)) + 1);
  return /^`|`$/.test(line) ? `${fence} ${line} ${fence}` : `${fence}${line}${fence}`;
}
/** Words of somebody else in one line. Signs that Markdown or GitHub would act on are only signs: nobody is called and no issue is closed by them. */
export const plain = (text: string) => text.trim().replace(/\s*\n\s*/g, " ").replace(/[\\`*_[\]<>|]/g, "\\$&").replace(/@(?=\w)/g, "@\u200b").replace(/#(?=\d)/g, "#\u200b");

/** What was asked, how it was split, what came out and who sent what back, as Markdown for a pull request. It names nobody as an author. */
export function recordOf(book: Book, say: RecordWords, nameOf: (agent: string) => string, money: (usd: number) => string): string {
  const { job, reviews, notes, runs, asks } = book;
  const plan = book.plan as Plan | null;
  const out: string[] = [`# ${plain(job.text.split("\n")[0])}`];
  const rest = job.text.split("\n").slice(1).map((line) => line.trim()).filter(Boolean);
  if (rest.length) out.push(rest.map((line) => `> ${plain(line)}`).join("\n>\n"));
  out.push(`${say.states[job.state]}. ${job.spend.usd === null ? say.unknown : say.cost(money(job.spend.usd))}`);
  const part = (title: string, lines: string[]) => { if (lines.length) out.push(`## ${title}`, lines.join("\n")); };
  if (book.summary) part(say.result, [book.summary.text.trim().split(/\n+/).map(plain).join("\n\n")]);
  if (plan) part(say.plan, [...(plan.why ? [plain(plan.why), ""] : []), ...plan.parts.map(({ title, brief, agent, done }, n) => `${n + 1}. **${plain(title)}** (${plain(nameOf(agent))}): ${plain(brief)} ${say.done}: ${plain(done)}`)]);
  // Two agents may have been in one file, so they are put together by its name.
  const files = new Map<string, { added: number; removed: number }>();
  for (const { files: some } of Object.values(book.files)) for (const { path, added, removed } of some) { const old = files.get(path) ?? { added: 0, removed: 0 }; files.set(path, { added: old.added + added, removed: old.removed + removed }); }
  const all = [...files].sort(([a], [b]) => (a < b ? -1 : 1));
  part(say.changes, [...all.slice(0, MOST_FILES).map(([path, { added, removed }]) => `- ${tick(path)} +${added} −${removed}`), ...(all.length > MOST_FILES ? [`- ${say.more(all.length - MOST_FILES)}`] : [])]);
  // Only how it ended counts: on the way there tests are red now and then.
  const last = runs.filter(({ test, state }) => test && state !== "running").at(-1);
  if (last) part(say.tests, [`${tick(last.command)}: ${say.states[last.state]}`]);
  part(say.back, reviews.filter(({ passed }) => !passed).flatMap(({ part: id, round, notes }) => [`- **${plain(plan?.parts.find((one) => one.id === id)?.title ?? id)}**, ${say.round(round)}`, ...notes.map(({ path, line, text }) => `  - ${path ? `${tick(`${path}${line ? `:${line}` : ""}`)} ` : ""}${plain(text)}`)]));
  part(say.notes, notes.map(({ note, reply }) => `- ${note.path ? `${tick(`${note.path}${note.line ? `:${note.line}` : ""}`)} ` : ""}${plain(note.text)}${reply ? ` → ${plain(reply.text)}` : ""}`));
  part(say.asked, asks.filter(({ answer }) => answer).map(({ command, answer }) => `- ${tick(command)}: ${answer === "no" ? say.no : say.yes}`));
  return `${out.join("\n\n")}\n`;
}
