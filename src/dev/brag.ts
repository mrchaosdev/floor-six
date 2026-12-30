import type { Book } from "./store.ts";

/** What a finished job can be proud of, in numbers only: no code, no names of files or of the project, and not what was asked for. */
export type Brag = { hands: number; minutes: number; files: number; added: number; removed: number; back: number; red: number; usd: number | null };

export function bragOf(book: Book): Brag {
  const start = book.log[0]?.at ?? 0;
  const end = book.log.findLast(({ body }) => body.kind === "job" && body.job.state === "ready")?.at ?? book.log.at(-1)?.at ?? start;
  // Two agents may have been in one file.
  const wrote = Object.values(book.files).flatMap(({ files }) => files);
  return {
    hands: book.agents.length,
    minutes: Math.max(1, Math.round((end - start) / 60_000)),
    files: new Set(wrote.map(({ path }) => path)).size,
    added: wrote.reduce((sum, file) => sum + file.added, 0),
    removed: wrote.reduce((sum, file) => sum + file.removed, 0),
    back: book.reviews.filter(({ passed }) => !passed).length,
    red: book.runs.filter(({ test, state, agent }) => test && state === "failed" && agent).length,
    usd: book.job.spend.usd,
  };
}

/** One day of somebody in the team. `whipped` counts what the whip came down for: work that was sent back and tests that failed. */
export type Day = { id: string; passed: number; added: number; removed: number; whipped: number };

/** Who did how much in the jobs that were handed out since `since`, the busiest first. */
export function dayOf(books: Book[], since: number): Day[] {
  const all = new Map<string, Day>();
  const of = (id: string) => { let day = all.get(id); if (!day) all.set(id, day = { id, passed: 0, added: 0, removed: 0, whipped: 0 }); return day; };
  for (const book of books) {
    if (book.job.created < since) continue;
    for (const { part, passed } of book.reviews) { const by = book.plan?.parts.find(({ id }) => id === part)?.agent; if (by) of(by)[passed ? "passed" : "whipped"]++; }
    for (const { agent, test, state } of book.runs) if (agent && test && state === "failed") of(agent).whipped++;
    for (const [id, { files }] of Object.entries(book.files)) for (const { added, removed } of files) { const day = of(id); day.added += added; day.removed += removed; }
  }
  return [...all.values()].filter(({ id }) => id).sort((a, b) => b.passed - a.passed || b.added + b.removed - a.added - a.removed);
}
